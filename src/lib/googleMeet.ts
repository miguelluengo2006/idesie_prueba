/**
 * Google Meet para las llamadas con admisiones: el equipo conecta una vez su cuenta de Google desde el CRM y,
 * cada vez que se reserva una llamada (web o Gisella), se crea el evento en su Google Calendar con enlace de Meet.
 * Se habla directamente con la API REST de Google (sin dependencias). El token de acceso se guarda cifrado.
 */
import crypto from 'crypto';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { decrypt, encrypt } from '@/lib/encryption';
import { CALL_DURATION_MIN } from '@/lib/booking';

export const GOOGLE_SCOPES = ['https://www.googleapis.com/auth/calendar.events', 'openid', 'email'];
export const GOOGLE_CALLBACK_PATH = '/api/google/callback';

export function googleConfigured(): boolean {
  return !!process.env.GOOGLE_OAUTH_CLIENT_ID?.trim() && !!process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim();
}

const stateKey = () => process.env.ENCRYPTION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || '';

/** Estado firmado del flujo OAuth: quién conecta y hasta cuándo vale (10 min). */
export function signState(p: { ownerId: string; userId: string }, now = Date.now()): string {
  const body = Buffer.from(JSON.stringify({ o: p.ownerId, u: p.userId, e: now + 10 * 60_000, n: crypto.randomBytes(8).toString('hex') })).toString('base64url');
  const sig = crypto.createHmac('sha256', stateKey()).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifyState(state: unknown, now = Date.now()): { ownerId: string; userId: string } | null {
  if (typeof state !== 'string' || state.length > 600) return null;
  const [body, sig] = state.split('.');
  if (!body || !sig || !stateKey()) return null;
  const want = crypto.createHmac('sha256', stateKey()).update(body).digest('base64url');
  if (want.length !== sig.length || !crypto.timingSafeEqual(Buffer.from(want), Buffer.from(sig))) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (typeof p.o !== 'string' || typeof p.u !== 'string' || typeof p.e !== 'number' || p.e < now) return null;
    return { ownerId: p.o, userId: p.u };
  } catch {
    return null;
  }
}

export function authUrl(site: string, state: string): string {
  const q = new URLSearchParams({
    client_id: process.env.GOOGLE_OAUTH_CLIENT_ID!.trim(),
    redirect_uri: `${site.replace(/\/$/, '')}${GOOGLE_CALLBACK_PATH}`,
    response_type: 'code',
    scope: GOOGLE_SCOPES.join(' '),
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}

async function tokenRequest(params: Record<string, string>): Promise<any> {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: process.env.GOOGLE_OAUTH_CLIENT_ID!.trim(), client_secret: process.env.GOOGLE_OAUTH_CLIENT_SECRET!.trim(), ...params }),
    signal: AbortSignal.timeout(10_000),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error_description || json.error || `Google respondió ${res.status}`);
  return json;
}

/** Email de la cuenta, leído del id_token que Google acaba de entregar por el canal del servidor. */
export function emailFromIdToken(idToken: unknown): string | null {
  if (typeof idToken !== 'string') return null;
  try {
    const p = JSON.parse(Buffer.from(idToken.split('.')[1] || '', 'base64url').toString('utf8'));
    return typeof p.email === 'string' ? p.email.toLowerCase() : null;
  } catch {
    return null;
  }
}

/** Canjea el código de Google y guarda la conexión. */
export async function connectGoogle(site: string, code: string, who: { ownerId: string; userId: string }): Promise<{ ok: true; email: string } | { ok: false; error: string }> {
  try {
    const t = await tokenRequest({ code, grant_type: 'authorization_code', redirect_uri: `${site.replace(/\/$/, '')}${GOOGLE_CALLBACK_PATH}` });
    if (!t.refresh_token) return { ok: false, error: 'Google no ha dado acceso permanente. Quita el acceso de la app en tu cuenta de Google y vuelve a conectar.' };
    if (!String(t.scope || '').includes('calendar.events')) return { ok: false, error: 'Hace falta dar permiso para crear eventos en Calendar.' };
    const email = emailFromIdToken(t.id_token) || 'cuenta de Google';
    const { error } = await supabaseAdmin.from('google_calendar_connections').upsert({
      owner_id: who.ownerId,
      google_email: email,
      refresh_token_enc: encrypt(t.refresh_token),
      calendar_id: 'primary',
      connected_by: who.userId,
      connected_at: new Date().toISOString(),
      last_error: null,
      last_error_at: null,
    });
    if (error) return { ok: false, error: 'No se pudo guardar la conexión.' };
    return { ok: true, email };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Error al conectar con Google' };
  }
}

export async function googleConnection(ownerId: string): Promise<{ email: string; connectedAt: string; lastError: string | null } | null> {
  const { data } = await supabaseAdmin.from('google_calendar_connections').select('google_email, connected_at, last_error').eq('owner_id', ownerId).maybeSingle();
  return data ? { email: data.google_email, connectedAt: data.connected_at, lastError: data.last_error } : null;
}

export async function disconnectGoogle(ownerId: string): Promise<void> {
  const { data } = await supabaseAdmin.from('google_calendar_connections').select('refresh_token_enc').eq('owner_id', ownerId).maybeSingle();
  if (data?.refresh_token_enc) {
    try {
      await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(decrypt(data.refresh_token_enc))}`, { method: 'POST', signal: AbortSignal.timeout(8000) });
    } catch {
      /* si Google no responde, se borra igualmente */
    }
  }
  await supabaseAdmin.from('google_calendar_connections').delete().eq('owner_id', ownerId);
}

async function calendarAuth(ownerId: string): Promise<{ token: string; calendarId: string } | null> {
  if (!googleConfigured()) return null;
  const { data } = await supabaseAdmin.from('google_calendar_connections').select('refresh_token_enc, calendar_id').eq('owner_id', ownerId).maybeSingle();
  if (!data) return null;
  try {
    const t = await tokenRequest({ grant_type: 'refresh_token', refresh_token: decrypt(data.refresh_token_enc) });
    return { token: t.access_token, calendarId: data.calendar_id || 'primary' };
  } catch (e) {
    await noteError(ownerId, e);
    return null;
  }
}

async function noteError(ownerId: string, e: unknown) {
  const msg = (e instanceof Error ? e.message : String(e)).slice(0, 300);
  console.error('google meet:', msg);
  await supabaseAdmin.from('google_calendar_connections').update({ last_error: msg, last_error_at: new Date().toISOString() }).eq('owner_id', ownerId);
}

export type MeetInfo = { event_id: string; url: string };

/** Cuerpo del evento: título, descripción para el equipo y la videollamada de Meet. */
export function meetEventBody(l: { id: string; name: string; phone: string | null; email: string | null }, at: Date, site: string, withConference: boolean) {
  const end = new Date(at.getTime() + CALL_DURATION_MIN * 60000);
  return {
    summary: `Admisiones IDESIE · ${l.name}`.slice(0, 200),
    description: [`Llamada con admisiones (${CALL_DURATION_MIN} min).`, l.phone ? `Teléfono: ${l.phone}` : '', l.email ? `Email: ${l.email}` : '', site ? `Ficha: ${site.replace(/\/$/, '')}/portal/calls?open=${l.id}` : ''].filter(Boolean).join('\n'),
    start: { dateTime: at.toISOString() },
    end: { dateTime: end.toISOString() },
    ...(withConference ? { conferenceData: { createRequest: { requestId: `idesie-${l.id}-${at.getTime()}`, conferenceSolutionKey: { type: 'hangoutsMeet' } } } } : {}),
    reminders: { useDefault: true },
  };
}

function meetUrlOf(ev: any): string | null {
  if (typeof ev?.hangoutLink === 'string') return ev.hangoutLink;
  const ep = (ev?.conferenceData?.entryPoints || []).find((p: any) => p.entryPointType === 'video');
  return typeof ep?.uri === 'string' ? ep.uri : null;
}

/**
 * Crea (o mueve, si ya había) el evento con Meet de la llamada. Devuelve el enlace o null si no hay cuenta
 * conectada o Google falla: la reserva nunca depende de esto.
 */
export async function upsertMeetEvent(ownerId: string, l: { id: string; name: string; phone: string | null; email: string | null }, at: Date, existing: MeetInfo | null, site: string): Promise<MeetInfo | null> {
  const auth = await calendarAuth(ownerId);
  if (!auth) return null;
  const base = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(auth.calendarId)}/events`;
  const headers = { Authorization: `Bearer ${auth.token}`, 'Content-Type': 'application/json' };
  try {
    if (existing?.event_id) {
      const res = await fetch(`${base}/${encodeURIComponent(existing.event_id)}?conferenceDataVersion=1&sendUpdates=none`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify(meetEventBody(l, at, site, false)),
        signal: AbortSignal.timeout(10_000),
      });
      if (res.ok) {
        const ev = await res.json();
        return { event_id: ev.id, url: meetUrlOf(ev) || existing.url };
      }
      // Si lo borraron a mano en Calendar, se crea uno nuevo
    }
    const res = await fetch(`${base}?conferenceDataVersion=1&sendUpdates=none`, { method: 'POST', headers, body: JSON.stringify(meetEventBody(l, at, site, true)), signal: AbortSignal.timeout(10_000) });
    const ev = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(ev?.error?.message || `Calendar respondió ${res.status}`);
    const url = meetUrlOf(ev);
    if (!url) throw new Error('Google no ha devuelto enlace de Meet');
    await supabaseAdmin.from('google_calendar_connections').update({ last_error: null, last_error_at: null }).eq('owner_id', ownerId);
    return { event_id: ev.id, url };
  } catch (e) {
    await noteError(ownerId, e);
    return null;
  }
}

export async function deleteMeetEvent(ownerId: string, eventId: string): Promise<void> {
  const auth = await calendarAuth(ownerId);
  if (!auth) return;
  await fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(auth.calendarId)}/events/${encodeURIComponent(eventId)}?sendUpdates=none`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${auth.token}` },
    signal: AbortSignal.timeout(10_000),
  }).catch((e) => noteError(ownerId, e));
}

export const isMeetInfo = (v: any): v is MeetInfo => !!v && typeof v.event_id === 'string' && typeof v.url === 'string';
