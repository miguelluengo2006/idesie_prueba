/**
 * Calendly ↔ CRM. Las llamadas se reservan en Calendly y aquí se copian al lead: hora, videollamada, enlaces
 * para cambiar o cancelar y una nota. Con el plan gratuito de Calendly no hay avisos automáticos (webhooks), así que:
 * - la web avisa al momento cuando alguien reserva en el widget (syncInviteeUri),
 * - y cada 5 minutos se repasan las reservas (syncCalendly) para lo que se haga fuera: el enlace de Calendly en
 *   WhatsApp, los cambios y cancelaciones desde los emails de Calendly, o las reservas que haga el equipo allí.
 * Necesita CALENDLY_TOKEN (token personal de Calendly) en Vercel.
 */
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { sendTelegram } from '@/lib/telegram';
import { BOOKING_TZ, countryFromPhone, countryFromTz, countryShortName, isValidTz } from '@/lib/booking';
import { BOOKING_LEAD_FIELDS, CALENDLY_MEET, madridLabel, notifyBooking, stampNow, type BookingLead } from '@/lib/bookingActions';
import { apiUrl, inviteeAnswers, inviteePhone, joinUrl, leadFromRef, type CalendlyEvent, type CalendlyInvitee } from '@/lib/calendly';

const API = 'https://api.calendly.com';

export const calendlyToken = () => process.env.CALENDLY_TOKEN?.trim() || '';
export const calendlyConfigured = () => calendlyToken().length > 20;

export class CalendlyError extends Error {
  constructor(message: string, public status = 0) {
    super(message);
  }
}

async function api<T = any>(pathOrUrl: string, init?: RequestInit): Promise<T> {
  const url = pathOrUrl.startsWith('https://') ? pathOrUrl : `${API}${pathOrUrl}`;
  if (!url.startsWith(`${API}/`)) throw new CalendlyError('URL de Calendly no válida');
  const res = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${calendlyToken()}`, 'Content-Type': 'application/json', ...(init?.headers || {}) },
    cache: 'no-store',
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    const msg = res.status === 401 ? 'El token de Calendly no es válido o ha caducado.' : res.status === 403 ? 'Tu plan de Calendly no permite esta acción.' : `Calendly respondió ${res.status}`;
    console.error('calendly:', res.status, url.replace(/\?.*/, ''), body.slice(0, 300));
    throw new CalendlyError(msg, res.status);
  }
  return (res.status === 204 ? null : await res.json()) as T;
}

export type CalendlyState = {
  owner_id: string;
  user_uri: string | null;
  user_name: string | null;
  event_type_uri: string | null;
  event_name: string | null;
  scheduling_url: string | null;
  last_sync_at: string | null;
  last_error: string | null;
  updated_at: string;
};

async function loadState(ownerId: string): Promise<CalendlyState | null> {
  const { data } = await supabaseAdmin.from('calendly_state').select('*').eq('owner_id', ownerId).maybeSingle();
  return (data as CalendlyState) || null;
}

async function saveState(ownerId: string, patch: Partial<CalendlyState>) {
  await supabaseAdmin.from('calendly_state').upsert({ owner_id: ownerId, ...patch, updated_at: new Date().toISOString() });
}

/**
 * La cuenta de Calendly y su tipo de evento (el primero activo: con el plan gratuito solo hay uno).
 * Se vuelve a mirar cada 6 horas por si cambian el evento.
 */
export async function calendlyAccount(ownerId: string, force = false): Promise<CalendlyState | null> {
  if (!calendlyConfigured()) return null;
  const st = await loadState(ownerId);
  const fresh = st?.scheduling_url && st.user_uri && Date.now() - Date.parse(st.updated_at) < 6 * 3600_000;
  if (fresh && !force) return st;
  try {
    const me = await api<{ resource: { uri: string; name: string; scheduling_url: string } }>('/users/me');
    const types = await api<{ collection: { uri: string; name: string; scheduling_url: string; active: boolean }[] }>(
      `/event_types?user=${encodeURIComponent(me.resource.uri)}&active=true&count=20`
    );
    const chosen = process.env.CALENDLY_EVENT_URL?.trim();
    const et = types.collection.find((t) => chosen && t.scheduling_url === chosen) || types.collection.find((t) => t.active) || null;
    const patch = {
      user_uri: me.resource.uri,
      user_name: me.resource.name,
      event_type_uri: et?.uri || null,
      event_name: et?.name || null,
      scheduling_url: et?.scheduling_url || me.resource.scheduling_url,
      last_error: et ? null : 'No hay ningún tipo de evento activo en Calendly.',
    };
    await saveState(ownerId, patch);
    return { ...(st || { owner_id: ownerId, last_sync_at: null, updated_at: '' }), ...patch, updated_at: new Date().toISOString() } as CalendlyState;
  } catch (e) {
    await saveState(ownerId, { last_error: e instanceof Error ? e.message : 'No se pudo conectar con Calendly.' });
    return st;
  }
}

/** Enlace de reserva para la web y para WhatsApp; null si Calendly no está conectado. */
export async function calendlyUrl(ownerId: string): Promise<string | null> {
  return (await calendlyAccount(ownerId))?.scheduling_url || null;
}

type Outcome = 'booked' | 'moved' | 'cancelled' | 'same' | 'skipped' | 'conflict';

/** Busca el lead de la reserva: por la referencia firmada, por la reserva ya vista, por email o por teléfono. */
async function findLead(ownerId: string, inv: CalendlyInvitee, ev: CalendlyEvent, phone: string | null): Promise<BookingLead | null> {
  const get = async (id: string) => (await supabaseAdmin.from('leads').select(BOOKING_LEAD_FIELDS).eq('owner_id', ownerId).eq('id', id).maybeSingle()).data as BookingLead | null;
  const byRef = leadFromRef(inv.tracking?.utm_content);
  if (byRef) {
    const l = await get(byRef);
    if (l) return l;
  }
  const { data: seen } = await supabaseAdmin.from('calendly_events').select('lead_id').eq('event_uri', ev.uri).maybeSingle();
  if (seen?.lead_id) {
    const l = await get(seen.lead_id);
    if (l) return l;
  }
  // Un cambio de hora desde Calendly crea otra reserva: el lead es el de la reserva anterior
  if (inv.old_invitee) {
    const { data: prev } = await supabaseAdmin.from('calendly_events').select('lead_id').eq('owner_id', ownerId).eq('invitee_uri', inv.old_invitee).maybeSingle();
    if (prev?.lead_id) {
      const l = await get(prev.lead_id);
      if (l) return l;
    }
  }
  const email = (inv.email || '').trim().toLowerCase();
  if (email) {
    const { data } = await supabaseAdmin.from('leads').select(BOOKING_LEAD_FIELDS).eq('owner_id', ownerId).ilike('email', email).order('created_at', { ascending: false }).limit(5);
    const list = (data || []) as BookingLead[];
    const pick = list.find((l) => l.status !== 'lost') || list[0];
    if (pick) return pick;
  }
  const digits = (phone || '').replace(/\D/g, '');
  if (digits.length >= 9) {
    const { data } = await supabaseAdmin.from('leads').select(BOOKING_LEAD_FIELDS).eq('owner_id', ownerId).ilike('phone', `%${digits.slice(-9)}`).order('created_at', { ascending: false }).limit(5);
    const list = (data || []) as BookingLead[];
    const pick = list.find((l) => l.status !== 'lost') || list[0];
    if (pick) return pick;
  }
  return null;
}

async function createLead(ownerId: string, inv: CalendlyInvitee, phone: string | null): Promise<BookingLead | null> {
  const t = inv.tracking || {};
  const utm = Object.fromEntries(Object.entries({ utm_source: t.utm_source, utm_medium: t.utm_medium, utm_campaign: t.utm_campaign }).filter(([, v]) => v));
  const extra = inviteeAnswers(inv);
  const { data, error } = await supabaseAdmin
    .from('leads')
    .insert({
      owner_id: ownerId,
      name: (inv.name || inv.email || 'Sin nombre').slice(0, 200),
      email: (inv.email || '').slice(0, 320),
      phone: phone ? phone.slice(0, 40) : null,
      message: ['Ha reservado una llamada en Calendly.', ...extra].join('\n').slice(0, 4000),
      source: 'website',
      kind: 'call',
      status: 'new',
      answers: { origin: 'calendly', ...(Object.keys(utm).length ? { utm } : {}) },
    })
    .select(BOOKING_LEAD_FIELDS)
    .single();
  if (error) {
    console.error('calendly: could not create lead', error);
    return null;
  }
  return data as BookingLead;
}

/** Aplica una reserva (o su cancelación) al lead. `quiet`: la primera vez se importa sin avisar de cada una. */
async function applyPair(ownerId: string, ev: CalendlyEvent, inv: CalendlyInvitee, site: string, quiet: boolean): Promise<{ outcome: Outcome; leadId: string | null; at: string | null }> {
  const phone = inviteePhone(inv, ev);
  const active = ev.status === 'active' && inv.status !== 'canceled';
  let l = await findLead(ownerId, inv, ev, phone);
  const at = new Date(ev.start_time);
  const remember = (leadId: string | null) =>
    supabaseAdmin.from('calendly_events').upsert({
      event_uri: ev.uri,
      owner_id: ownerId,
      invitee_uri: inv.uri,
      lead_id: leadId,
      start_time: ev.start_time,
      status: active ? 'active' : 'canceled',
      seen_updated_at: ev.updated_at || null,
      updated_at: new Date().toISOString(),
    });

  if (!active) {
    // Si ha cambiado la hora, la reserva nueva llega por su lado y ya mueve la llamada
    if (inv.rescheduled || !l || !l.call_at || new Date(l.call_at).getTime() !== at.getTime()) {
      await remember(l?.id || null);
      return { outcome: 'skipped', leadId: l?.id || null, at: null };
    }
    const who = inv.cancellation?.canceler_type === 'host' ? 'El equipo ha cancelado' : 'Ha cancelado';
    const reason = inv.cancellation?.reason ? ` Motivo: ${inv.cancellation.reason.slice(0, 200)}` : '';
    const note = `[${stampNow()}] ${who} la llamada de ${madridLabel(at)} (hora de Madrid) en Calendly.${reason}`;
    const answers = { ...(l.answers || {}) };
    delete answers.meet;
    delete answers.calendly;
    const now = new Date().toISOString();
    const { error } = await supabaseAdmin.from('leads').update({ call_at: null, notes: l.notes ? `${l.notes}\n${note}` : note, answers, next_action_at: now, updated_at: now }).eq('id', l.id);
    if (error) throw error;
    await remember(l.id);
    if (!quiet) {
      const tz = isValidTz(l.answers?.booking?.tz) ? l.answers.booking.tz : BOOKING_TZ;
      await notifyBooking(site, { ...l, answers }, 'cancelled', null, l.call_at, tz, countryShortName(countryFromTz(tz)), 'calendly').catch((e) => console.error('calendly: cancel notify', e));
    }
    return { outcome: 'cancelled', leadId: l.id, at: null };
  }

  if (!l) l = await createLead(ownerId, inv, phone);
  if (!l) return { outcome: 'skipped', leadId: null, at: null };

  const tz = isValidTz(inv.timezone) ? inv.timezone : BOOKING_TZ;
  const country = countryFromPhone(l.phone || phone) || countryFromTz(tz);
  const meetUrl = joinUrl(ev.location);
  const calendly = { event: ev.uri, invitee: inv.uri, cancel_url: inv.cancel_url || null, reschedule_url: inv.reschedule_url || null };
  const answers = {
    ...(l.answers || {}),
    booking: { tz, country: country?.code || null, by: 'calendly' },
    calendly,
    ...(meetUrl ? { meet: { url: meetUrl, event_id: CALENDLY_MEET } } : {}),
  };
  if (!meetUrl) delete (answers as any).meet;

  const prevAt = l.call_at;
  const same = !!prevAt && new Date(prevAt).getTime() === at.getTime();
  if (same) {
    // Misma hora: solo se guardan los enlaces (por si es la primera vez que la vemos o ha cambiado el Meet)
    await supabaseAdmin.from('leads').update({ answers }).eq('id', l.id);
    await remember(l.id);
    return { outcome: 'same', leadId: l.id, at: at.toISOString() };
  }
  const mode: 'booked' | 'moved' = prevAt && new Date(prevAt).getTime() > Date.now() - 3600_000 ? 'moved' : 'booked';
  const local = tz !== BOOKING_TZ ? `, ${at.toLocaleTimeString('es-ES', { timeZone: tz, hour: '2-digit', minute: '2-digit' })} en ${countryShortName(country) || tz}` : '';
  const extra = inviteeAnswers(inv);
  const note =
    (mode === 'moved'
      ? `[${stampNow()}] Ha cambiado su llamada en Calendly de ${madridLabel(prevAt!)} a ${madridLabel(at)} (hora de Madrid)${local}.`
      : `[${stampNow()}] Ha reservado su llamada en Calendly: ${madridLabel(at)} (hora de Madrid)${local}.`) + (extra.length ? ` ${extra.join(' · ')}` : '');
  const update: Record<string, unknown> = {
    call_at: at.toISOString(),
    notes: l.notes ? `${l.notes}\n${note}` : note,
    answers,
    next_action_at: at.toISOString(),
    updated_at: new Date().toISOString(),
  };
  if (!l.phone && phone) update.phone = phone.slice(0, 40);
  // Igual que al reservar en la web: una llamada ya hecha o un descartado que vuelve pasan a «Nuevo»
  if (l.status === 'call' || l.status === 'lost') update.status = 'new';
  const { error } = await supabaseAdmin.from('leads').update(update).eq('id', l.id);
  if (error) {
    if ((error as { code?: string }).code === '23505') {
      await remember(l.id);
      await sendTelegram(
        `⚠️ <b>Reserva de Calendly que choca con otra llamada</b>\n👤 ${l.name.replace(/[<>&]/g, '')}\n🗓 ${madridLabel(at)} hora de Madrid\nYa hay otra llamada guardada a esa hora en el CRM. Revisa las dos.`,
        { label: 'Abrir en el panel', url: `${site.replace(/\/$/, '')}/portal/calls` }
      ).catch(() => false);
      return { outcome: 'conflict', leadId: l.id, at: at.toISOString() };
    }
    throw error;
  }
  await remember(l.id);
  // Si ha reservado otra hora desde la web en lugar de usar «cambiar» de Calendly, la reserva anterior se anula allí
  const prevEvent = typeof l.answers?.calendly?.event === 'string' ? l.answers.calendly.event : null;
  if (prevEvent && prevEvent !== ev.uri && !inv.old_invitee) {
    await cancelCalendlyBooking(prevEvent, 'Ha elegido otra hora').catch((e) => console.error('calendly: cancel previous', e));
  }
  const saved = { ...l, ...update, answers } as BookingLead;
  if (!quiet) await notifyBooking(site, saved, mode, at, mode === 'moved' ? prevAt : null, tz, countryShortName(country), 'calendly').catch((e) => console.error('calendly: notify', e));
  return { outcome: mode, leadId: l.id, at: at.toISOString() };
}

const EVENT_FIELDS = (r: any): CalendlyEvent => r.resource ?? r;

/** Una reserva concreta (la que acaba de hacer alguien en el widget de la web). */
export async function syncInviteeUri(ownerId: string, uri: string, site: string): Promise<{ outcome: Outcome; leadId: string | null; at: string | null }> {
  const url = apiUrl(uri);
  if (!url || !url.includes('/invitees/')) throw new CalendlyError('Reserva no válida', 400);
  const inv = (await api<{ resource: CalendlyInvitee }>(url)).resource;
  const evUrl = apiUrl(inv.event || '');
  if (!evUrl) throw new CalendlyError('Reserva sin evento', 400);
  const ev = EVENT_FIELDS(await api(evUrl));
  // Solo las del usuario conectado (el widget podría mandarnos cualquier URI)
  const st = await calendlyAccount(ownerId);
  const members: { user?: string }[] = (ev as any).event_memberships || [];
  if (st?.user_uri && members.length && !members.some((m) => m.user === st.user_uri)) throw new CalendlyError('Esa reserva no es de esta cuenta', 403);
  return applyPair(ownerId, ev, inv, site, false);
}

async function listEvents(userUri: string, status: 'active' | 'canceled', min: Date, max: Date): Promise<CalendlyEvent[]> {
  const out: CalendlyEvent[] = [];
  let next: string | null =
    `/scheduled_events?user=${encodeURIComponent(userUri)}&status=${status}&min_start_time=${encodeURIComponent(min.toISOString())}` +
    `&max_start_time=${encodeURIComponent(max.toISOString())}&sort=start_time:asc&count=100`;
  for (let page = 0; next && page < 5; page++) {
    const r: { collection: CalendlyEvent[]; pagination?: { next_page?: string | null } } = await api(next);
    out.push(...(r.collection || []));
    next = r.pagination?.next_page || null;
  }
  return out;
}

/** Repasa las reservas de Calendly (de hace 2 horas a 90 días vista) y copia al CRM lo que haya cambiado. */
export async function syncCalendly(ownerId: string, site: string): Promise<{ ok: boolean; checked: number; changed: number; error?: string }> {
  if (!calendlyConfigured()) return { ok: false, checked: 0, changed: 0, error: 'Calendly no está conectado' };
  const st = await calendlyAccount(ownerId);
  if (!st?.user_uri) return { ok: false, checked: 0, changed: 0, error: st?.last_error || 'No se pudo conectar con Calendly' };
  const quiet = !st.last_sync_at;
  const now = Date.now();
  const min = new Date(now - 2 * 3600_000);
  const max = new Date(now + 90 * 86400_000);
  try {
    // Primero las canceladas: así un cambio de hora acaba siempre en la hora nueva
    const [canceled, active] = await Promise.all([listEvents(st.user_uri, 'canceled', min, max), listEvents(st.user_uri, 'active', min, max)]);
    const all = [...canceled, ...active];
    const { data: seenRows } = all.length
      ? await supabaseAdmin.from('calendly_events').select('event_uri, status, seen_updated_at').in('event_uri', all.map((e) => e.uri))
      : { data: [] };
    const seen = new Map((seenRows || []).map((r: any) => [r.event_uri, r]));
    let changed = 0;
    let imported = 0;
    for (const ev of all) {
      const s = seen.get(ev.uri);
      if (s && s.status === ev.status && s.seen_updated_at === (ev.updated_at || null)) continue;
      const uuid = ev.uri.split('/').pop();
      const inv = await api<{ collection: CalendlyInvitee[] }>(`/scheduled_events/${uuid}/invitees?count=10`);
      const list = inv.collection || [];
      for (const i of ev.status === 'active' ? list.filter((x) => x.status !== 'canceled').slice(0, 1) : list.slice(0, 1)) {
        const r = await applyPair(ownerId, ev, i, site, quiet).catch((e) => (console.error('calendly: apply', e), null));
        if (r && r.outcome !== 'skipped' && r.outcome !== 'same') changed++;
        if (r && r.outcome === 'booked') imported++;
      }
      if (!list.length) await supabaseAdmin.from('calendly_events').upsert({ event_uri: ev.uri, owner_id: ownerId, start_time: ev.start_time, status: ev.status, seen_updated_at: ev.updated_at || null });
    }
    await saveState(ownerId, { last_sync_at: new Date().toISOString(), last_error: null });
    if (quiet && imported) {
      await sendTelegram(`📅 <b>Calendly conectado</b>\nHe copiado al CRM ${imported} ${imported === 1 ? 'llamada ya reservada' : 'llamadas ya reservadas'}. A partir de ahora os aviso de cada reserva nueva.`, {
        label: 'Ver llamadas',
        url: `${site.replace(/\/$/, '')}/portal/calls`,
      }).catch(() => false);
    }
    return { ok: true, checked: all.length, changed };
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Error con Calendly';
    await saveState(ownerId, { last_error: msg });
    return { ok: false, checked: 0, changed: 0, error: msg };
  }
}

/** Cancela en Calendly la reserva de un lead (desde el CRM). Calendly avisa a la persona por email. */
export async function cancelCalendlyBooking(eventUri: string, reason: string): Promise<void> {
  const url = apiUrl(eventUri);
  if (!url || url.includes('/invitees/')) throw new CalendlyError('Reserva no válida', 400);
  await api(`${url}/cancellation`, { method: 'POST', body: JSON.stringify({ reason: reason.slice(0, 200) }) });
}

/** Estado para el CRM. */
export async function calendlyStatus(ownerId: string) {
  if (!calendlyConfigured()) return { configured: false as const };
  const st = await calendlyAccount(ownerId);
  return {
    configured: true as const,
    name: st?.user_name || null,
    eventName: st?.event_name || null,
    url: st?.scheduling_url || null,
    lastSyncAt: st?.last_sync_at || null,
    error: st?.last_error || null,
  };
}

/** Al cancelar una llamada desde la web o el CRM, también se anula en Calendly si se reservó allí. */
export async function cancelLeadInCalendly(l: { answers: any }, reason: string): Promise<void> {
  const ev = typeof l.answers?.calendly?.event === 'string' ? l.answers.calendly.event : null;
  if (!ev || !calendlyConfigured()) return;
  await cancelCalendlyBooking(ev, reason).catch((e) => console.error('calendly: cancel', e));
}
