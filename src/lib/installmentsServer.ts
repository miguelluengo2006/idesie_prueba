import { randomBytes } from 'node:crypto';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { sanitizeString } from '@/lib/validation';
import { mailerFor, resolveLeadMailer, sendLeadMail } from '@/lib/leadMailer';
import { sendTelegram } from '@/lib/telegram';
import { gisella } from '@/lib/gisellaSettings';
import { esc } from '@/lib/emailTemplates';
import { formatEur, toCents } from '@/lib/shop';
import { buildFlywireUrl, flywireWebhookEnabled, orderStatusFromFlywire, type FlywireEvent } from '@/lib/flywire';
import { moodleConfigured, setMoodleAccess } from '@/lib/moodle';
import { accessClosedEmail, installmentPaidEmail, noticeEmail, planCreatedEmail, type PlanMail } from '@/lib/installmentsEmail';
import {
  NOTICE, ONLINE_SLUG, addDays, buildSchedule, closeDate, formatDay, isDay, madridDay, madridHour, mustClose, nextInstallment, noticeFor, installmentName, overdueCount, validatePlan,
  type Installment, type InstallmentStatus, type PlanAccess, type PlanStatus,
} from '@/lib/installments';

type Row = Record<string, any>;
type Result = { ok: true; message?: string } | { ok: false; error: string; status: number };

export interface Plan {
  id: string; ownerId: string; token: string; firstName: string; lastName: string; email: string; phone: string; program: string;
  status: PlanStatus; access: PlanAccess; accessChangedAt: string | null; log: string; createdAt: string; installments: Installment[];
}

const installmentFromRow = (r: Row): Installment => ({
  id: r.id, position: r.position, amountCents: r.amount_cents, dueDate: r.due_date, extendedTo: r.extended_to ?? null, reference: r.reference,
  status: r.status as InstallmentStatus, lastNotice: r.last_notice, claimedAt: r.claimed_at ?? null, paidAt: r.paid_at ?? null,
});
const planFromRow = (r: Row): Plan => ({
  id: r.id, ownerId: r.owner_id, token: r.public_token, firstName: r.first_name, lastName: r.last_name, email: r.email, phone: r.phone, program: r.program,
  status: r.status, access: r.access, accessChangedAt: r.access_changed_at ?? null, log: r.log ?? '', createdAt: r.created_at,
  installments: ((r.plan_installments || []) as Row[]).map(installmentFromRow).sort((a, b) => a.position - b.position),
});
const SELECT = '*, plan_installments(*)';

/** El cierre automático solo se enciende a propósito, cuando pagos y Moodle estén probados. */
export const autoAccessEnabled = () => process.env.INSTALLMENTS_AUTO_ACCESS === 'on' && moodleConfigured();

export const planUrl = (site: string, token: string) => `${site.replace(/\/$/, '')}/cuotas/${token}`;
const siteBase = () => (process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_APP_URL || '').replace(/\/$/, '');
const nowIso = () => new Date().toISOString();

async function loadPlan(col: 'id' | 'public_token', value: string, ownerId?: string): Promise<Plan | null> {
  let q = supabaseAdmin.from('payment_plans').select(SELECT).eq(col, value);
  if (ownerId) q = q.eq('owner_id', ownerId);
  const { data } = await q.maybeSingle();
  return data ? planFromRow(data) : null;
}
/** El plan de pago de un alumno (por su email, ya verificado al entrar en su espacio). El cancelado no cuenta. */
export async function planByEmail(ownerId: string, email: string): Promise<Plan | null> {
  const { data } = await supabaseAdmin.from('payment_plans').select(SELECT).eq('owner_id', ownerId).eq('email', email.toLowerCase()).neq('status', 'cancelled').order('created_at', { ascending: false }).limit(1).maybeSingle();
  return data ? planFromRow(data) : null;
}
export const planByToken = (token: string) => loadPlan('public_token', token);

/* ── Avisos ─────────────────────────────────────────────────────────────── */

async function mailStudent(plan: Plan, mail: PlanMail, key: string): Promise<boolean> {
  try {
    const mailer = await resolveLeadMailer(supabaseAdmin, plan.ownerId);
    if (!mailer) return false;
    await sendLeadMail(mailerFor(mailer, plan.email), { ...mail, replyTo: mailer.to.split(',')[0].trim(), idempotencyKey: key });
    return true;
  } catch (e) {
    console.error('Cuotas: no se pudo enviar el correo:', e);
    return false;
  }
}

async function tellTeam(plan: Plan, head: string, lines: string[] = []): Promise<void> {
  const site = siteBase();
  await sendTelegram(
    [`<b>${esc(head)}</b>`, esc(`${plan.firstName} ${plan.lastName} · ${plan.program}`), ...lines.map(esc)].join('\n'),
    site ? { label: 'Ver cuotas', url: `${site}/portal/cuotas` } : undefined
  ).catch(() => false);
}

async function addLog(planId: string, line: string): Promise<void> {
  const { data } = await supabaseAdmin.from('payment_plans').select('log').eq('id', planId).maybeSingle();
  const stamp = new Date().toLocaleString('es-ES', { timeZone: 'Europe/Madrid', dateStyle: 'short', timeStyle: 'short' });
  await supabaseAdmin.from('payment_plans').update({ log: [data?.log, `${stamp} · ${line}`].filter(Boolean).join('\n'), updated_at: nowIso() }).eq('id', planId);
}

/* ── Crear ──────────────────────────────────────────────────────────────── */

export interface NewPlan { orderId?: string | null; firstName: string; lastName: string; email: string; phone: string; program?: string; totalEur: number; count: number; firstDue: string; initialEur?: number }

export async function createPlan(ownerId: string, input: NewPlan, by: string, site: string): Promise<{ ok: true; token: string; emailed: boolean } | { ok: false; error: string; status: number }> {
  const p = {
    firstName: sanitizeString(input.firstName || '', 100), lastName: sanitizeString(input.lastName || '', 120), email: (input.email || '').trim().toLowerCase(),
    phone: sanitizeString(input.phone || '', 25), totalCents: toCents(Number(input.totalEur)), count: Number(input.count), firstDue: input.firstDue, initialCents: toCents(Number(input.initialEur || 0)),
  };
  const today = madridDay();
  const err = validatePlan(p, today);
  if (err) return { ok: false, error: err, status: 400 };
  if (input.orderId) {
    const { data: order } = await supabaseAdmin.from('shop_orders').select('id, status').eq('id', input.orderId).maybeSingle();
    if (order?.status !== 'paid') return { ok: false, error: 'Esa reserva no está pagada.', status: 409 };
  }
  const { data: row, error } = await supabaseAdmin
    .from('payment_plans')
    .insert({
      owner_id: ownerId, order_id: input.orderId || null, first_name: p.firstName, last_name: p.lastName, email: p.email, phone: p.phone,
      program: sanitizeString(input.program || 'Máster BIM Online', 160),
    })
    .select('id, public_token')
    .single();
  if (error || !row) {
    if (error?.code === '23505') return { ok: false, error: 'Esa reserva ya tiene un plan de pago.', status: 409 };
    console.error('Cuotas: no se pudo crear el plan:', error);
    return { ok: false, error: 'No se pudo crear el plan.', status: 500 };
  }
  const code = randomBytes(6).toString('hex').toUpperCase();
  const { error: e2 } = await supabaseAdmin.from('plan_installments').insert(
    buildSchedule(p.totalCents, p.count, p.firstDue, p.initialCents).map((i) => ({
      plan_id: row.id, position: i.position, amount_cents: i.amountCents, due_date: i.dueDate, reference: `CUO-${code}-${i.position}`,
      // El correo de alta ya dice cuándo vence la primera: no se repite el mismo día
      last_notice: noticeFor({ dueDate: i.dueDate, extendedTo: null, status: 'pending' }, today),
    }))
  );
  if (e2) {
    console.error('Cuotas: no se pudieron crear las cuotas:', e2);
    await supabaseAdmin.from('payment_plans').delete().eq('id', row.id);
    return { ok: false, error: 'No se pudo crear el plan.', status: 500 };
  }
  await addLog(row.id, `Plan creado por ${by}`);
  const plan = await loadPlan('id', row.id);
  const emailed = plan ? await mailStudent(plan, planCreatedEmail(plan, plan.installments, planUrl(site, plan.token)), `plan-created-${plan.id}`) : false;
  return { ok: true, token: row.public_token, emailed };
}

/* ── Listado del CRM ────────────────────────────────────────────────────── */

export async function listPlans(ownerId: string, site: string) {
  const today = madridDay();
  const [{ data, error }, { data: items }] = await Promise.all([
    supabaseAdmin.from('payment_plans').select(SELECT).eq('owner_id', ownerId).order('created_at', { ascending: false }).limit(500),
    supabaseAdmin
      .from('shop_order_items')
      .select('unit_price_eur, full_price_eur, product_name, shop_orders!inner(id, number, status, paid_at, buyer_first_name, buyer_last_name, buyer_email, buyer_phone)')
      .eq('product_slug', ONLINE_SLUG).eq('shop_orders.status', 'paid').not('full_price_eur', 'is', null).limit(200),
  ]);
  if (error) throw new Error(error.message);
  const used = new Set((data || []).map((r) => r.order_id).filter(Boolean));
  const plans = (data || []).map(planFromRow).map((p) => ({
    ...p,
    url: planUrl(site, p.token),
    overdue: p.status === 'active' ? overdueCount(p.installments, today) : 0,
    shouldClose: p.status === 'active' && p.access === 'open' && mustClose(p.installments, today),
    shouldOpen: p.access !== 'open' && canOpen(p, today),
  }));
  const reservations = ((items || []) as Row[])
    .map((i) => ({ order: (Array.isArray(i.shop_orders) ? i.shop_orders[0] : i.shop_orders) as Row, remainingEur: (toCents(Number(i.full_price_eur)) - toCents(Number(i.unit_price_eur))) / 100, paidEur: Number(i.unit_price_eur) }))
    .filter((x) => x.order && !used.has(x.order.id) && x.remainingEur > 0)
    .map(({ order: o, remainingEur, paidEur }) => ({ orderId: o.id, number: o.number, firstName: o.buyer_first_name, lastName: o.buyer_last_name, email: o.buyer_email, phone: o.buyer_phone ?? '', paidAt: o.paid_at, remainingEur, paidEur }));
  return { plans, reservations, today, moodle: moodleConfigured(), autoAccess: autoAccessEnabled() };
}

/** Se puede (re)abrir si ha pagado al menos la primera cuota y ninguna ha llegado a su fecha de cierre. */
function canOpen(plan: Plan, today: string): boolean {
  if (plan.status === 'cancelled') return false;
  return plan.installments.some((i) => i.position === 1 && i.status === 'paid') && !mustClose(plan.installments, today);
}

/* ── Acceso al campus ───────────────────────────────────────────────────── */

/**
 * Cambia el acceso. Con Moodle conectado lo aplica allí y solo si funciona lo guarda; sin conexión solo queda
 * anotado en el CRM y el mensaje avisa de que hay que hacerlo a mano en el campus.
 */
async function changeAccess(plan: Plan, open: boolean, by: string, site: string): Promise<Result> {
  const viaMoodle = moodleConfigured();
  if (viaMoodle) {
    try {
      await setMoodleAccess(plan.email, open);
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : 'No se pudo cambiar el acceso en el campus.', status: 502 };
    }
  }
  const { error } = await supabaseAdmin.from('payment_plans').update({ access: open ? 'open' : 'closed', access_changed_at: nowIso(), updated_at: nowIso() }).eq('id', plan.id);
  if (error) return { ok: false, error: 'No se pudo guardar el cambio.', status: 500 };
  await addLog(plan.id, `Acceso ${open ? 'abierto' : 'cerrado'} por ${by}${viaMoodle ? '' : ' (solo anotado: falta hacerlo en el campus)'}`);
  if (!open) {
    const pending = nextInstallment(plan.installments);
    if (pending) await mailStudent(plan, accessClosedEmail(plan, pending, planUrl(site, plan.token)), `plan-closed-${plan.id}-${madridDay()}`);
  }
  return { ok: true, message: viaMoodle ? undefined : `Anotado. El campus aún no está conectado: ${open ? 'abre' : 'suspende'} también la matrícula en Moodle.` };
}

/* ── Cuota pagada ───────────────────────────────────────────────────────── */

async function settle(installmentId: string, by: string, site: string): Promise<boolean> {
  const { data: changed } = await supabaseAdmin
    .from('plan_installments')
    .update({ status: 'paid', paid_at: nowIso(), confirmed_by: by, updated_at: nowIso() })
    .eq('id', installmentId).in('status', ['pending', 'claimed']).select('id, plan_id');
  if (!changed?.length) return false;
  const plan = await loadPlan('id', changed[0].plan_id);
  if (!plan) return true;
  const paid = plan.installments.find((i) => i.id === installmentId)!;
  const next = nextInstallment(plan.installments);
  const count = plan.installments.length;
  if (!next && plan.status === 'active') {
    await supabaseAdmin.from('payment_plans').update({ status: 'completed', updated_at: nowIso() }).eq('id', plan.id);
    plan.status = 'completed';
  }
  const name = installmentName(paid.position, plan.installments);
  await addLog(plan.id, `${name}: recibido (${by})`);
  await mailStudent(plan, installmentPaidEmail({ ...plan, count, name }, paid, next, planUrl(site, plan.token)), `installment-paid-${paid.id}`);

  const lines = [`${name}: ${formatEur(paid.amountCents)}`];
  if (plan.access !== 'open' && canOpen(plan, madridDay())) {
    if (autoAccessEnabled()) {
      const r = await changeAccess(plan, true, 'el sistema', site);
      lines.push('error' in r ? `No se ha podido abrir el acceso: ${r.error}` : 'Acceso al curso abierto.');
    } else lines.push(plan.access === 'closed' ? 'Ya está al día: vuelve a abrirle el acceso.' : 'Dale acceso al curso.');
  }
  await tellTeam(plan, next ? 'Cuota pagada' : 'Plan pagado por completo', lines);
  return true;
}

/** Aviso de Flywire de una cuota (referencia CUO-…). Idempotente; solo marca pagada si coinciden importe y moneda. */
export async function processInstallmentFlywireEvent(event: FlywireEvent, payload: unknown, site: string): Promise<'paid' | 'status_updated' | 'unknown' | 'amount_mismatch' | 'ignored'> {
  const { data: row } = await supabaseAdmin.from('plan_installments').select('*').eq('reference', event.reference).maybeSingle();
  // Registro de auditoría. No decide nada: si el proceso falla a medias, el reintento de Flywire debe poder terminarlo
  await supabaseAdmin.from('shop_payment_events').upsert(
    { dedupe_key: `${event.paymentId}:${event.status}:${event.eventDate}`, status: event.status, provider_ref: event.paymentId, amount_cents: event.amountToCents, outcome: row ? 'installment' : 'unknown_order', payload },
    { onConflict: 'dedupe_key', ignoreDuplicates: true }
  );
  if (!row) return 'unknown';
  const next = orderStatusFromFlywire(event.status);
  const plan = await loadPlan('id', row.plan_id);
  if (!plan) return 'unknown';
  const label = `${installmentName(row.position, plan.installments)}: ${formatEur(row.amount_cents)}`;

  // Un segundo pago de la misma cuota no pisa los datos del primero
  if (row.status === 'paid' && row.provider_ref && row.provider_ref !== event.paymentId) {
    if (next === 'paid') await tellTeam(plan, 'Posible pago duplicado', [label, `Flywire ${event.paymentId}. Revísalo por si hay que devolverlo.`]);
    return 'ignored';
  }
  await supabaseAdmin.from('plan_installments').update({ provider_ref: event.paymentId, provider_status: event.status, updated_at: nowIso() }).eq('id', row.id);

  if (next === 'paid') {
    if (event.amountToCents !== row.amount_cents || (event.currencyTo && event.currencyTo !== 'EUR')) {
      await tellTeam(plan, 'Pago con importe distinto', [label, `Flywire dice ${event.amountToCents === null ? 'un importe desconocido' : formatEur(event.amountToCents)}. Revísalo a mano.`]);
      return 'amount_mismatch';
    }
    if (row.status === 'cancelled') {
      await tellTeam(plan, 'Han pagado una cuota cancelada', [label, 'Revísalo a mano.']);
      return 'ignored';
    }
    return (await settle(row.id, 'Flywire', site)) ? 'paid' : 'status_updated';
  }
  if (next === 'refunded' && row.status === 'paid') {
    await supabaseAdmin.from('plan_installments').update({ status: 'pending', paid_at: null, confirmed_by: null, updated_at: nowIso() }).eq('id', row.id).eq('status', 'paid');
    if (plan.status === 'completed') await supabaseAdmin.from('payment_plans').update({ status: 'active', updated_at: nowIso() }).eq('id', plan.id);
    await addLog(plan.id, `Flywire ha devuelto un pago (${installmentName(row.position, plan.installments)}): vuelve a estar pendiente`);
    await tellTeam(plan, 'Pago devuelto', [label, 'La cuota vuelve a estar pendiente.']);
  }
  return 'status_updated';
}

/* ── Página del alumno ──────────────────────────────────────────────────── */

export function installmentPayUrl(plan: Plan, i: Installment, site: string): string {
  return buildFlywireUrl({
    totalCents: i.amountCents, firstName: plan.firstName, lastName: plan.lastName || '-', email: plan.email, orderNumber: i.reference, token: '',
    siteUrl: site.replace(/\/$/, ''), callbacks: flywireWebhookEnabled(), returnUrl: planUrl(site, plan.token),
  });
}

/** «Ya he pagado»: la cuota pasa a revisión y no se cierra el acceso. Solo una vez por cuota. */
export async function claimInstallment(token: string): Promise<Result> {
  const plan = await planByToken(token);
  if (!plan || plan.status !== 'active') return { ok: false, error: 'No encontramos este plan de pago.', status: 404 };
  const i = nextInstallment(plan.installments);
  if (!i || i.status === 'claimed') return { ok: true };
  const { data: changed } = await supabaseAdmin
    .from('plan_installments').update({ status: 'claimed', claimed_at: nowIso(), updated_at: nowIso() })
    .eq('id', i.id).eq('status', 'pending').is('claimed_at', null).select('id');
  if (!changed?.length) return { ok: false, error: 'Ya revisamos este pago y no nos consta. Escríbenos y lo vemos contigo.', status: 409 };
  await addLog(plan.id, `El alumno dice que ha pagado: ${installmentName(i.position, plan.installments)}`);
  await tellTeam(plan, 'Dice que ya ha pagado', [`${installmentName(i.position, plan.installments)}: ${formatEur(i.amountCents)}`, 'Compruébalo y confírmalo en el CRM. Mientras tanto no se cierra el acceso.']);
  return { ok: true };
}

/* ── Acciones del equipo ────────────────────────────────────────────────── */

export type PlanAction = 'mark_paid' | 'reject_claim' | 'extend' | 'open_access' | 'close_access' | 'cancel';
export const PLAN_ACTIONS: PlanAction[] = ['mark_paid', 'reject_claim', 'extend', 'open_access', 'close_access', 'cancel'];

export async function applyPlanAction(ownerId: string, planId: string, action: PlanAction, o: { installmentId?: string; until?: string }, by: string, site: string): Promise<Result> {
  const plan = await loadPlan('id', planId, ownerId);
  if (!plan) return { ok: false, error: 'Plan no encontrado.', status: 404 };
  if (action === 'open_access') return changeAccess(plan, true, by, site);
  if (action === 'close_access') return changeAccess(plan, false, by, site);
  if (plan.status !== 'active') return { ok: false, error: 'Este plan ya no está activo.', status: 409 };
  if (action === 'cancel') {
    await supabaseAdmin.from('plan_installments').update({ status: 'cancelled', updated_at: nowIso() }).eq('plan_id', plan.id).in('status', ['pending', 'claimed']);
    await supabaseAdmin.from('payment_plans').update({ status: 'cancelled', updated_at: nowIso() }).eq('id', plan.id);
    await addLog(plan.id, `Plan cancelado por ${by}`);
    return { ok: true, message: plan.access === 'open' ? 'Plan cancelado. El acceso al curso sigue abierto: ciérralo si corresponde.' : undefined };
  }
  const i = plan.installments.find((x) => x.id === o.installmentId);
  if (!i) return { ok: false, error: 'Cuota no encontrada.', status: 404 };
  const stale: Result = { ok: false, error: 'La cuota ha cambiado mientras tanto. Recarga la lista.', status: 409 };

  if (action === 'mark_paid') return (await settle(i.id, by, site)) ? { ok: true } : stale;
  if (action === 'reject_claim') {
    const { data } = await supabaseAdmin.from('plan_installments').update({ status: 'pending', updated_at: nowIso() }).eq('id', i.id).eq('status', 'claimed').select('id');
    if (!data?.length) return stale;
    await addLog(plan.id, `${by}: no ha llegado el pago (${installmentName(i.position, plan.installments)})`);
    return { ok: true };
  }
  // extend: nueva fecha de cierre; más tarde que la actual y como mucho dos meses
  const today = madridDay();
  if (!isDay(o.until) || o.until <= today || o.until <= closeDate(i)) return { ok: false, error: 'Elige una fecha posterior a la de cierre actual.', status: 400 };
  if (o.until > addDays(today, 60)) return { ok: false, error: 'Como mucho se pueden dar 60 días más.', status: 400 };
  const { data } = await supabaseAdmin
    .from('plan_installments')
    // Vuelve a tener su último aviso, tres días antes de la nueva fecha
    .update({ extended_to: o.until, last_notice: Math.min(i.lastNotice, NOTICE.late), updated_at: nowIso() })
    .eq('id', i.id).eq('status', 'pending').select('id');
  if (!data?.length) return stale;
  await addLog(plan.id, `${by} da más días para «${installmentName(i.position, plan.installments)}»: hasta el ${formatDay(o.until)}`);
  return { ok: true };
}

/* ── Tarea de cada hora ─────────────────────────────────────────────────── */

const noticeMail = (kind: number, plan: Plan, i: Installment, site: string) => noticeEmail(kind, { ...plan, count: plan.installments.length, name: installmentName(i.position, plan.installments) }, i, planUrl(site, plan.token));

/** Avisos de cuotas que toca enviar hoy, con su email ya escrito. */
export async function dueNotices(ownerId: string, site: string, now: Date = new Date()): Promise<{ plan: Plan; installment: Installment; mail: PlanMail }[]> {
  const today = madridDay(now);
  const { data, error } = await supabaseAdmin.from('payment_plans').select(SELECT).eq('owner_id', ownerId).eq('status', 'active');
  if (error) throw new Error(error.message);
  return (data || []).map(planFromRow).flatMap((plan) =>
    plan.installments.flatMap((i) => {
      const kind = noticeFor(i, today);
      if (kind <= i.lastNotice || (kind === NOTICE.due && i.dueDate !== today)) return [];
      const mail = noticeMail(kind, plan, i, site);
      return mail ? [{ plan, installment: i, mail }] : [];
    }));
}

/** Envía uno a mano, o lo deja pasar si `mail` es null. `last` es el último aviso que se veía al abrirlo. */
export async function resolveNotice(ownerId: string, installmentId: string, last: number, mail: PlanMail | null, site: string, now: Date = new Date()): Promise<'ok' | 'changed' | 'failed'> {
  const due = (await dueNotices(ownerId, site, now)).find((d) => d.installment.id === installmentId);
  if (!due || due.installment.lastNotice !== last) return 'changed';
  const kind = noticeFor(due.installment, madridDay(now));
  const { data: mine } = await supabaseAdmin.from('plan_installments').update({ last_notice: kind }).eq('id', installmentId).eq('status', 'pending').eq('last_notice', last).select('id');
  if (!mine?.length) return 'changed';
  if (!mail) return 'ok';
  // Sin retocar sale con su formato de siempre
  const out = mail.text === due.mail.text.trim() ? { ...due.mail, subject: mail.subject } : mail;
  if (await mailStudent(due.plan, out, `installment-${installmentId}-${kind}-${closeDate(due.installment)}`)) return 'ok';
  await supabaseAdmin.from('plan_installments').update({ last_notice: last }).eq('id', installmentId).eq('last_notice', kind);
  return 'failed';
}

/** Envía los avisos que tocan hoy y, si está encendido, cierra accesos. Solo de 9 a 20 h de Madrid. */
export async function runInstallmentNotices(site: string, now: Date = new Date()): Promise<{ sent: number; closed: number }> {
  const out = { sent: 0, closed: 0 };
  const hour = madridHour(now);
  if (hour < 9 || hour >= 20) return out;
  const today = madridDay(now);
  const { data: due } = await supabaseAdmin
    .from('plan_installments').select('plan_id, payment_plans!inner(status)').eq('status', 'pending').eq('payment_plans.status', 'active')
    .lt('last_notice', NOTICE.close).lte('due_date', addDays(today, 3)).order('due_date', { ascending: true }).limit(200);
  for (const planId of [...new Set((due || []).map((d) => d.plan_id as string))]) {
    const plan = await loadPlan('id', planId);
    if (!plan || plan.status !== 'active') continue;
    for (const i of plan.installments) {
      const kind = noticeFor(i, today);
      if (kind <= i.lastNotice) continue;
      // Los envía el equipo desde «Por enviar»; lo de cerrar el acceso sigue avisando al equipo
      if (kind !== NOTICE.close && gisella().manual) continue;
      // «Hoy vence» solo tiene sentido ese día
      if (kind === NOTICE.due && i.dueDate !== today) continue;
      const { data: mine } = await supabaseAdmin.from('plan_installments').update({ last_notice: kind }).eq('id', i.id).eq('status', 'pending').eq('last_notice', i.lastNotice).select('id');
      if (!mine?.length) continue;

      if (kind === NOTICE.close) {
        const lines = [`${installmentName(i.position, plan.installments)}: ${formatEur(i.amountCents)}, vencida el ${formatDay(i.dueDate)}`];
        const late = overdueCount(plan.installments, today);
        if (late > 1) lines.push(`Lleva ${late} cuotas sin pagar.`);
        if (plan.access === 'open' && autoAccessEnabled() && !gisella().manual) {
          const r = await changeAccess(plan, false, 'el sistema', site);
          if ('error' in r) await tellTeam(plan, 'No se ha podido cerrar el acceso', [...lines, r.error]);
          else { out.closed++; plan.access = 'closed'; await tellTeam(plan, 'Acceso cerrado por impago', lines); }
        } else {
          await tellTeam(plan, plan.access === 'open' ? 'Toca cerrar el acceso' : 'Cuota sin pagar', plan.access === 'open' ? [...lines, 'Ciérralo o dale más días desde el CRM.'] : lines);
        }
        continue;
      }
      const mail = noticeEmail(kind, { ...plan, count: plan.installments.length, name: installmentName(i.position, plan.installments) }, i, planUrl(site, plan.token));
      if (mail && (await mailStudent(plan, mail, `installment-${i.id}-${kind}-${closeDate(i)}`))) out.sent++;
      // Si el correo falla se deja como estaba para reintentar en la próxima hora
      else await supabaseAdmin.from('plan_installments').update({ last_notice: i.lastNotice }).eq('id', i.id).eq('last_notice', kind);
    }
  }
  return out;
}
