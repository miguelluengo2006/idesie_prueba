/** Espacio de alumnos, solo servidor: sesiones, base de datos, archivos privados, avisos y pagos. */
import { cookies } from 'next/headers';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { esc } from '@/lib/emailTemplates';
import { hashToken, newToken, sendJobMail, idesieNotifyEmail } from '@/lib/jobBoardServer';
import { sendTelegram } from '@/lib/telegram';
import { buildFlywireUrl, flywireWebhookEnabled, orderStatusFromFlywire, type FlywireEvent } from '@/lib/flywire';
import { phoneKey } from '@/lib/leadActions';
import { manageCallUrl } from '@/lib/bookingServer';
import { leadToken } from '@/lib/metaCapi';
import { reachedStatus, isLeadStatus } from '@/lib/admissions';
import {
  STORAGE_BUCKET,
  STUDENT_PATH,
  STUDENT_PAY_PATH,
  STUDENT_ENTER_PATH,
  STUDENT_LOGIN_TTL_MS,
  STUDENT_SESSION_COOKIE,
  STUDENT_SESSION_TTL_MS,
  PROGRAMS,
  reqsFor,
  formatEurCents,
  isStudentToken,
  leadStatusFor,
  paymentsSummary,
  type ApplicationStatus,
  type DocRequirement,
  type ProgramId,
  type StudentDocument,
  type StudentPayment,
} from '@/lib/students';

export interface Student {
  id: string;
  owner_id: string;
  email: string;
  name: string;
  phone: string;
  active: boolean;
}

export interface ApplicationRow {
  id: string;
  owner_id: string;
  student_id: string;
  lead_id: string | null;
  cohort_id: string | null;
  program: string;
  country: string;
  status: ApplicationStatus;
  source: 'web' | 'invite';
  team_notes: string;
  submitted_at: string | null;
  decided_at: string | null;
  created_at: string;
  updated_at: string;
  /** Documentos elegidos para esta persona; null = la lista general de su modalidad */
  doc_ids: string[] | null;
}

export const APP_FIELDS = 'doc_ids, required_ids, id, owner_id, student_id, lead_id, cohort_id, program, country, status, source, team_notes, submitted_at, decided_at, created_at, updated_at';
export const DOC_FIELDS = 'id, requirement_id, label, file_name, mime, size_bytes, status, review_note, created_at, reviewed_at';
export const PAY_FIELDS = 'id, concept, amount_cents, due_date, reference, status, method, receipt_name, paid_at, created_at';
const plain = (v: unknown) => String(v ?? '').replace(/[<>&]/g, '');

/* ── Sesiones ───────────────────────────────────────────────────────────── */

export async function currentStudent(): Promise<Student | null> {
  const token = (await cookies()).get(STUDENT_SESSION_COOKIE)?.value;
  if (!isStudentToken(token)) return null;
  const { data } = await supabaseAdmin
    .from('student_sessions')
    .select('id, expires_at, revoked_at, last_seen_at, students!inner(id, owner_id, email, name, phone, active)')
    .eq('token_hash', hashToken(token))
    .maybeSingle();
  if (!data || data.revoked_at || new Date(data.expires_at) <= new Date()) return null;
  const s = (data as any).students as Student;
  if (!s?.active) return null;
  if (Date.now() - new Date(data.last_seen_at).getTime() > 10 * 60_000) {
    await supabaseAdmin.from('student_sessions').update({ last_seen_at: new Date().toISOString() }).eq('id', data.id);
  }
  return s;
}

/** Enlace de acceso de un solo uso (30 minutos). null si ya ha pedido 5 en la última hora. */
export async function createStudentLoginLink(studentId: string, opts: { ip: string; origin: string; /** Para elegir contraseña nada más entrar */ password?: boolean }): Promise<string | null> {
  const since = new Date(Date.now() - 3600_000).toISOString();
  const { count } = await supabaseAdmin.from('student_login_tokens').select('id', { count: 'exact', head: true }).eq('student_id', studentId).gte('created_at', since);
  if ((count ?? 0) >= 5) return null;
  const { token, hash } = newToken();
  const { error } = await supabaseAdmin.from('student_login_tokens').insert({
    student_id: studentId,
    token_hash: hash,
    expires_at: new Date(Date.now() + STUDENT_LOGIN_TTL_MS).toISOString(),
    ip: opts.ip,
  });
  if (error) throw new Error(error.message);
  return `${opts.origin}${STUDENT_ENTER_PATH}#t=${token}${opts.password ? '&p=1' : ''}`;
}

export async function redeemStudentToken(token: string, meta: { ip: string; userAgent: string | null }): Promise<{ token: string; studentId: string } | null> {
  if (!isStudentToken(token)) return null;
  const now = new Date().toISOString();
  const { data: used } = await supabaseAdmin
    .from('student_login_tokens')
    .update({ used_at: now })
    .eq('token_hash', hashToken(token))
    .is('used_at', null)
    .gt('expires_at', now)
    .select('student_id')
    .maybeSingle();
  if (!used) return null;
  const { data: st } = await supabaseAdmin.from('students').select('id, active').eq('id', used.student_id).maybeSingle();
  if (!st?.active) return null;
  return { token: await openStudentSession(st.id, 'link', meta), studentId: st.id };
}

/** Abre una sesión y devuelve el valor de la cookie. Quien la llama ya ha comprobado quién es. */
export async function openStudentSession(studentId: string, via: 'link' | 'password', meta: { ip: string; userAgent: string | null }): Promise<string> {
  const { token: sessionToken, hash } = newToken();
  const { error } = await supabaseAdmin.from('student_sessions').insert({
    student_id: studentId,
    via,
    token_hash: hash,
    expires_at: new Date(Date.now() + STUDENT_SESSION_TTL_MS).toISOString(),
    ip: meta.ip,
    user_agent: meta.userAgent?.slice(0, 300) ?? null,
  });
  if (error) throw new Error(error.message);
  await supabaseAdmin.from('students').update({ last_login_at: new Date().toISOString() }).eq('id', studentId);
  return sessionToken;
}

export async function revokeStudentSession(token: string | undefined) {
  if (!isStudentToken(token)) return;
  await supabaseAdmin.from('student_sessions').update({ revoked_at: new Date().toISOString() }).eq('token_hash', hashToken(token)).is('revoked_at', null);
}

export const studentCookieOptions = () => ({ httpOnly: true, secure: true, sameSite: 'lax' as const, path: '/', maxAge: Math.floor(STUDENT_SESSION_TTL_MS / 1000) });

/* ── Emails ─────────────────────────────────────────────────────────────── */

function mailShell(title: string, hi: string, paragraphs: string[], cta?: { label: string; url: string }, foot?: string) {
  const html = `<!doctype html><html lang="es"><body style="margin:0;background:#eef3fc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#0d1522">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="520" cellpadding="0" cellspacing="0" style="max-width:520px;width:100%;background:#ffffff;border-radius:16px;overflow:hidden">
<tr><td style="background:#0a1f44;padding:24px 28px;color:#ffffff;font:700 13px/1 sans-serif;letter-spacing:.24em;text-transform:uppercase">IDESIE · ${esc(title)}</td></tr>
<tr><td style="padding:28px">
<p style="margin:0 0 14px;font-size:16px">${esc(hi)}</p>
${paragraphs.map((p) => `<p style="margin:0 0 16px;font-size:16px;line-height:1.55">${esc(p)}</p>`).join('\n')}
${cta ? `<a href="${esc(cta.url)}" style="display:inline-block;margin-top:6px;background:#0063e6;color:#ffffff;border-radius:999px;padding:14px 26px;font:700 15px/1 sans-serif;text-decoration:none">${esc(cta.label)}</a>` : ''}
${foot ? `<p style="margin:26px 0 0;font-size:13px;line-height:1.55;color:#5b6577">${esc(foot)}</p>` : ''}
</td></tr></table></td></tr></table></body></html>`;
  const text = [hi, '', ...paragraphs, ...(cta ? ['', `${cta.label}: ${cta.url}`] : []), ...(foot ? ['', foot] : []), '', 'IDESIE Business & Tech School'].join('\n');
  return { html, text };
}

const hello = (name: string) => (name ? `Hola, ${name.trim().split(/\s+/)[0]}:` : 'Hola:');

export function studentLoginEmail(name: string, link: string, first: boolean, program = 'Máster BIM') {
  const subject = first ? 'Tu espacio de alumno de IDESIE: completa tu solicitud' : 'Tu enlace para entrar en tu espacio de alumno de IDESIE';
  const body = first
    ? [`Ya tienes tu espacio de alumno para el ${program}. Desde ahí subes la documentación, sigues el estado de tu solicitud y ves tus pagos.`, 'El enlace caduca en 30 minutos y solo sirve una vez. Cuando caduque, pide otro desde idesie.com/alumnos con tu email, o entra con la contraseña que elijas.']
    : ['Pulsa el botón para entrar en tu espacio de alumno. El enlace caduca en 30 minutos y solo sirve una vez.'];
  return { subject, ...mailShell('Espacio de alumno', hello(name), body, { label: 'Entrar en mi espacio', url: link }, 'Si no lo has pedido tú, ignora este correo: nadie puede entrar sin él.') };
}

export function studentPasswordResetEmail(name: string, link: string) {
  return { subject: 'Elige tu contraseña del espacio de alumno de IDESIE', ...mailShell('Espacio de alumno', hello(name), ['Pulsa el botón para entrar y elegir tu contraseña. El enlace caduca en 30 minutos y solo sirve una vez.'], { label: 'Elegir mi contraseña', url: link }, 'Si no lo has pedido tú, ignora este correo: tu contraseña no cambia.') };
}

export function studentPasswordChangedEmail(name: string, siteUrl: string) {
  return { subject: 'Has cambiado tu contraseña de IDESIE', ...mailShell('Espacio de alumno', hello(name), ['La contraseña de tu espacio de alumno se acaba de guardar. Hemos cerrado la sesión en los demás dispositivos.', 'Si no has sido tú, elige otra ahora con «He olvidado mi contraseña» y avísanos respondiendo a este correo.'], { label: 'Ir a mi espacio', url: `${siteUrl.replace(/\/$/, '')}${STUDENT_PATH}?entrar=1` }) };
}

export function studentUpdateEmail(name: string, kind: 'needs_changes' | 'accepted' | 'rejected' | 'payment_added' | 'payment_paid', detail: string, siteUrl: string) {
  const url = `${siteUrl.replace(/\/$/, '')}${kind.startsWith('payment') ? STUDENT_PAY_PATH : STUDENT_PATH}`;
  const map = {
    needs_changes: { subject: 'Tu solicitud de IDESIE: hay algo que revisar', p: ['Hemos revisado tu documentación y necesitamos que cambies algo.', detail] },
    accepted: { subject: 'Tu solicitud de IDESIE ha sido aceptada', p: ['¡Enhorabuena! El equipo de admisiones ha aceptado tu solicitud.', detail || 'En tu espacio de alumno verás los siguientes pasos y los pagos para reservar tu plaza.'] },
    rejected: { subject: 'Sobre tu solicitud de IDESIE', p: ['Hemos revisado tu solicitud y esta vez no podemos seguir adelante con ella.', detail || 'Si tienes dudas, responde a este correo y te lo explicamos.'] },
    payment_added: { subject: 'Tienes un pago pendiente en tu espacio de alumno', p: [detail, 'Puedes pagarlo con tarjeta o transferencia internacional (Flywire) o por transferencia bancaria y subir el justificante.'] },
    payment_paid: { subject: 'Hemos recibido tu pago', p: [detail, 'Lo tienes registrado en tu espacio de alumno.'] },
  }[kind];
  return { subject: map.subject, ...mailShell('Espacio de alumno', hello(name), map.p.filter(Boolean), { label: kind.startsWith('payment') ? 'Ver mis pagos' : 'Ir a mi espacio', url }, 'Entra con tu contraseña o pide un enlace de acceso a tu email.') };
}

export async function mailStudent(to: string, mail: { subject: string; html: string; text: string }) {
  return sendJobMail(to, mail, process.env.LEAD_REPLY_TO?.trim() || idesieNotifyEmail());
}

/* ── Datos ──────────────────────────────────────────────────────────────── */

export async function upsertStudent(ownerId: string, v: { email: string; name: string; phone: string }): Promise<Student> {
  const { data: found } = await supabaseAdmin.from('students').select('id, owner_id, email, name, phone, active').eq('email', v.email).maybeSingle();
  if (found) {
    const patch: Record<string, unknown> = {};
    if (!found.name && v.name) patch.name = v.name;
    if (!found.phone && v.phone) patch.phone = v.phone;
    if (Object.keys(patch).length) await supabaseAdmin.from('students').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', found.id);
    return { ...found, ...patch } as Student;
  }
  const { data, error } = await supabaseAdmin.from('students').insert({ owner_id: ownerId, email: v.email, name: v.name, phone: v.phone }).select('id, owner_id, email, name, phone, active').single();
  if (error) throw new Error(error.message);
  return data as Student;
}

/** El lead del CRM de esa persona (por email o teléfono), el más reciente. */
export async function findLeadFor(ownerId: string, email: string, phone: string): Promise<{ id: string; cohort_id: string | null; status: string } | null> {
  if (email) {
    const { data } = await supabaseAdmin.from('leads').select('id, cohort_id, status').eq('owner_id', ownerId).ilike('email', email).order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (data) return data;
  }
  const key = phoneKey(phone);
  if (!key) return null;
  const { data } = await supabaseAdmin.from('leads').select('id, cohort_id, status, phone').eq('owner_id', ownerId).order('created_at', { ascending: false }).limit(1000);
  return (data || []).find((l: any) => phoneKey(l.phone) === key) || null;
}

/** Crea la solicitud o devuelve la abierta que ya tenga en esa convocatoria. */
export async function createApplication(
  ownerId: string,
  student: Student,
  v: { cohortId: string | null; country?: string; source: 'web' | 'invite'; leadId?: string | null; program: ProgramId }
): Promise<{ app: ApplicationRow; created: boolean }> {
  let q = supabaseAdmin.from('student_applications').select(APP_FIELDS).eq('student_id', student.id).eq('program', PROGRAMS[v.program].program).not('status', 'in', '(rejected,withdrawn)');
  q = v.cohortId ? q.eq('cohort_id', v.cohortId) : q.is('cohort_id', null);
  const { data: open } = await q.order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (open) return { app: open as ApplicationRow, created: false };
  const leadId = v.leadId ?? (await findLeadFor(ownerId, student.email, student.phone))?.id ?? null;
  const { data, error } = await supabaseAdmin
    .from('student_applications')
    .insert({ owner_id: ownerId, student_id: student.id, cohort_id: v.cohortId, country: v.country || '', source: v.source, lead_id: leadId, program: PROGRAMS[v.program].program })
    .select(APP_FIELDS)
    .single();
  if (error) throw new Error(error.message);
  return { app: data as ApplicationRow, created: true };
}

const REQ_FIELDS = 'id, label, help, required, position, active, modality, application_id, kind';

/** La lista general (la que se edita en «Documentos y transferencia»). */
export async function loadRequirements(ownerId: string, activeOnly = true): Promise<DocRequirement[]> {
  let q = supabaseAdmin.from('student_doc_requirements').select(REQ_FIELDS).eq('owner_id', ownerId).is('application_id', null);
  if (activeOnly) q = q.eq('active', true);
  const { data } = await q.order('position', { ascending: true }).order('created_at', { ascending: true });
  return (data || []) as DocRequirement[];
}

/** Todos, también los quitados de la lista y los de una sola persona: para resolver qué se pide en cada solicitud. */
export async function loadAllRequirements(ownerId: string): Promise<DocRequirement[]> {
  const { data } = await supabaseAdmin.from('student_doc_requirements').select(REQ_FIELDS).eq('owner_id', ownerId).order('position', { ascending: true }).order('created_at', { ascending: true });
  return (data || []) as DocRequirement[];
}
export const requirementsOf = async (app: ApplicationRow) => reqsFor(await loadAllRequirements(app.owner_id), app);

/** Guarda qué documentos se piden a esta persona; los escritos a mano se crean solo para ella. */
export async function setDocsForApplication(ownerId: string, appId: string, docs: { id: string | null; label: string; required: boolean }[]): Promise<boolean> {
  const all = await loadAllRequirements(ownerId);
  const ids: string[] = [];
  const must: string[] = [];
  for (const [i, d] of docs.entries()) {
    if (d.id) {
      // Solo de la lista general o de esta misma solicitud
      const r = all.find((x) => x.id === d.id && (!x.application_id || x.application_id === appId));
      if (r) ids.push(r.id);
      if (r && d.required) must.push(r.id);
      continue;
    }
    const { data, error } = await supabaseAdmin.from('student_doc_requirements').insert({ owner_id: ownerId, application_id: appId, label: d.label, required: d.required, position: 100 + i }).select('id').single();
    if (error || !data) return false;
    ids.push(data.id);
    if (d.required) must.push(data.id);
  }
  const { error } = await supabaseAdmin.from('student_applications').update({ doc_ids: ids, required_ids: must, updated_at: new Date().toISOString() }).eq('id', appId).eq('owner_id', ownerId);
  return !error;
}

export async function loadTransferDetails(ownerId: string): Promise<string> {
  const { data } = await supabaseAdmin.from('student_settings').select('transfer_details').eq('owner_id', ownerId).maybeSingle();
  return data?.transfer_details || '';
}

export interface ApplicationBundle {
  app: ApplicationRow;
  student: Student;
  cohort: { id: string; name: string; starts_at: string } | null;
  docs: StudentDocument[];
  payments: StudentPayment[];
}

export async function loadBundle(appId: string): Promise<ApplicationBundle | null> {
  const { data: app } = await supabaseAdmin.from('student_applications').select(APP_FIELDS).eq('id', appId).maybeSingle();
  if (!app) return null;
  const [st, co, docs, pays] = await Promise.all([
    supabaseAdmin.from('students').select('id, owner_id, email, name, phone, active').eq('id', app.student_id).maybeSingle(),
    app.cohort_id ? supabaseAdmin.from('cohorts').select('id, name, starts_at').eq('id', app.cohort_id).maybeSingle() : Promise.resolve({ data: null }),
    supabaseAdmin.from('student_documents').select(DOC_FIELDS).eq('application_id', appId).order('created_at', { ascending: false }),
    supabaseAdmin.from('student_payments').select(PAY_FIELDS).eq('application_id', appId).order('due_date', { ascending: true, nullsFirst: false }).order('created_at', { ascending: true }),
  ]);
  if (!st.data) return null;
  return { app: app as ApplicationRow, student: st.data as Student, cohort: (co.data as any) || null, docs: (docs.data || []) as StudentDocument[], payments: (pays.data || []) as StudentPayment[] };
}

/** La solicitud que ve el alumno: la más reciente que no esté retirada. */
export async function latestApplicationOf(studentId: string): Promise<ApplicationRow | null> {
  const { data } = await supabaseAdmin.from('student_applications').select(APP_FIELDS).eq('student_id', studentId).neq('status', 'withdrawn').order('created_at', { ascending: false }).limit(1).maybeSingle();
  return (data as ApplicationRow) || null;
}

/** Convocatorias del presencial que aún no han empezado. */
export async function openCohorts(ownerId: string): Promise<{ id: string; name: string; starts_at: string }[]> {
  const today = new Date().toISOString().slice(0, 10);
  const { data } = await supabaseAdmin.from('cohorts').select('id, name, starts_at').eq('owner_id', ownerId).gte('starts_at', today).order('starts_at', { ascending: true });
  return data || [];
}

/** La llamada reservada de esa persona, si está por venir (o acaba de empezar), para enseñarla en su espacio. */
export async function upcomingCallOf(leadId: string | null, site: string, now = Date.now()): Promise<{ at: string; tz: string | null; meetUrl: string | null; manageUrl: string } | null> {
  if (!leadId) return null;
  const { data } = await supabaseAdmin.from('leads').select('call_at, answers').eq('id', leadId).maybeSingle();
  if (!data?.call_at || new Date(data.call_at).getTime() < now - 3600_000) return null;
  const meet = data.answers?.meet?.url;
  return { at: data.call_at, tz: data.answers?.booking?.tz || null, meetUrl: typeof meet === 'string' && meet.startsWith('https://meet.google.com/') ? meet : null, manageUrl: manageCallUrl(site, leadId, leadToken(leadId)) };
}

/* ── Archivos privados ──────────────────────────────────────────────────── */

export async function storeFile(path: string, bytes: ArrayBuffer, mime: string): Promise<void> {
  const { error } = await supabaseAdmin.storage.from(STORAGE_BUCKET).upload(path, bytes, { contentType: mime, upsert: false });
  if (error) throw new Error(error.message);
}

/**
 * Subida directa del navegador a Supabase (Vercel no acepta cuerpos de más de 4,5 MB): el servidor da una ruta
 * y un permiso de subida de un solo uso; después se comprueba que el archivo existe antes de registrarlo.
 */
export async function signedUpload(path: string): Promise<{ path: string; token: string } | null> {
  const { data, error } = await supabaseAdmin.storage.from(STORAGE_BUCKET).createSignedUploadUrl(path);
  if (error || !data) return null;
  return { path: data.path, token: data.token };
}

/** Tamaño y tipo del archivo ya subido (null si no está). */
export async function storedFileInfo(path: string): Promise<{ size: number; mime: string } | null> {
  const slash = path.lastIndexOf('/');
  const dir = path.slice(0, slash);
  const name = path.slice(slash + 1);
  const { data } = await supabaseAdmin.storage.from(STORAGE_BUCKET).list(dir, { search: name, limit: 5 });
  const f = (data || []).find((x: any) => x.name === name) as any;
  if (!f) return null;
  return { size: Number(f.metadata?.size || 0), mime: String(f.metadata?.mimetype || '') };
}

export async function removeFile(path: string): Promise<void> {
  await supabaseAdmin.storage.from(STORAGE_BUCKET).remove([path]);
}

/** Enlace firmado de 5 minutos para ver un archivo. */
export async function signedFileUrl(path: string, downloadName?: string): Promise<string | null> {
  const { data } = await supabaseAdmin.storage.from(STORAGE_BUCKET).createSignedUrl(path, 300, downloadName ? { download: downloadName } : undefined);
  return data?.signedUrl || null;
}

/* ── CRM: el lead avanza con la solicitud ───────────────────────────────── */

export async function syncLeadFromApplication(appId: string): Promise<void> {
  const b = await loadBundle(appId);
  if (!b?.app.lead_id) return;
  const { data: lead } = await supabaseAdmin.from('leads').select('id, status, cohort_id').eq('id', b.app.lead_id).maybeSingle();
  if (!lead) return;
  const target = leadStatusFor(b.app, paymentsSummary(b.payments, new Date().toISOString().slice(0, 10)));
  const patch: Record<string, unknown> = {};
  if (target && isLeadStatus(lead.status) && (lead.status === 'lost' || !reachedStatus(lead.status, target))) patch.status = target;
  if (b.app.cohort_id && !lead.cohort_id) patch.cohort_id = b.app.cohort_id;
  if (Object.keys(patch).length) await supabaseAdmin.from('leads').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', lead.id);
}

/* ── Avisos al equipo (bot de alertas) ──────────────────────────────────── */

export async function notifyTeam(site: string, appId: string, head: string, lines: string[]): Promise<void> {
  await sendTelegram([head, ...lines.filter(Boolean).map(plain)].join('\n'), { label: 'Abrir la solicitud', url: `${site.replace(/\/$/, '')}/portal/solicitudes?open=${appId}` }).catch(() => false);
}

/* ── Pagos ──────────────────────────────────────────────────────────────── */

export function paymentFlywireUrl(p: { amount_cents: number; reference: string }, student: Student, siteUrl: string): string {
  const parts = student.name.trim().split(/\s+/);
  return buildFlywireUrl({
    totalCents: p.amount_cents,
    firstName: parts[0] || student.name,
    lastName: parts.slice(1).join(' ') || '-',
    email: student.email,
    orderNumber: p.reference,
    token: '',
    siteUrl,
    callbacks: flywireWebhookEnabled(),
    returnUrl: `${siteUrl.replace(/\/$/, '')}${STUDENT_PAY_PATH}`,
  });
}

/** Aviso de Flywire de un pago de matrícula (referencia MAT-…). Idempotente; solo marca pagado si el importe coincide. */
export async function processStudentFlywireEvent(event: FlywireEvent, site: string): Promise<'paid' | 'status_updated' | 'unknown' | 'amount_mismatch' | 'ignored'> {
  const { data: pay } = await supabaseAdmin.from('student_payments').select('id, application_id, status, amount_cents, concept').eq('reference', event.reference).maybeSingle();
  if (!pay) return 'unknown';
  await supabaseAdmin.from('student_payments').update({ provider_ref: event.paymentId, provider_status: event.status, updated_at: new Date().toISOString() }).eq('id', pay.id);
  if (orderStatusFromFlywire(event.status) !== 'paid') return 'status_updated';
  if (event.amountToCents !== pay.amount_cents || (event.currencyTo && event.currencyTo !== 'EUR')) {
    await notifyTeam(site, pay.application_id, '⚠️ <b>Pago de Flywire con importe distinto</b>', [`${pay.concept}: esperado ${formatEurCents(pay.amount_cents)}, recibido ${event.amountToCents ?? '?'} céntimos ${event.currencyTo || ''}`, 'Revísalo a mano.']);
    return 'amount_mismatch';
  }
  const { data: changed } = await supabaseAdmin
    .from('student_payments')
    .update({ status: 'paid', method: 'flywire', paid_at: new Date().toISOString(), confirmed_by: 'Flywire', updated_at: new Date().toISOString() })
    .eq('id', pay.id)
    .neq('status', 'paid')
    .select('id');
  if (!changed?.length) return 'ignored';
  await afterPaymentPaid(pay.application_id, pay.id, site);
  return 'paid';
}

export async function afterPaymentPaid(appId: string, paymentId: string, site: string): Promise<void> {
  const b = await loadBundle(appId);
  if (!b) return;
  const p = b.payments.find((x) => x.id === paymentId);
  if (!p) return;
  await syncLeadFromApplication(appId);
  await notifyTeam(site, appId, '💶 <b>Pago de matrícula recibido</b>', [`👤 ${b.student.name}`, `🧾 ${p.concept}: ${formatEurCents(p.amount_cents)}${p.method === 'flywire' ? ' (Flywire)' : ''}`]);
  await mailStudent(b.student.email, studentUpdateEmail(b.student.name, 'payment_paid', `Hemos recibido tu pago de ${formatEurCents(p.amount_cents)} (${p.concept}).`, site));
}
