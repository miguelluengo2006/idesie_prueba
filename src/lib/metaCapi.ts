/**
 * API de conversiones de Meta (CAPI): el mismo evento que manda el píxel, pero desde el servidor.
 * Sirve para no perder leads cuando el navegador bloquea el píxel (iPhone, bloqueadores, cookies que tardan en cargar).
 * Meta junta los dos envíos gracias a `event_id` (el píxel usa el mismo: `lead-<id>`, `call-<id>`).
 *
 * Solo se envía si la persona aceptó las cookies de publicidad (lo dice el navegador en `consent`).
 * Necesita META_CAPI_TOKEN (Administrador de eventos → píxel → Configuración → API de conversiones → Generar token)
 * y el ID del píxel (NEXT_PUBLIC_META_PIXEL_ID). Sin token, no hace nada.
 */
import crypto from 'crypto';

const GRAPH = 'https://graph.facebook.com/v21.0';

const sha = (v: string) => crypto.createHash('sha256').update(v).digest('hex');

/** Normalización que pide Meta antes del hash: minúsculas y sin espacios; el teléfono, solo dígitos con prefijo. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}
export function normalizePhone(phone: string): string {
  let digits = phone.replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  // Un móvil español sin prefijo (9 cifras que empiezan por 6, 7, 8 o 9): se le pone el 34
  if (!phone.trim().startsWith('+') && digits.length === 9 && /^[6789]/.test(digits)) digits = `34${digits}`;
  return digits;
}
export function splitName(name: string): { fn?: string; ln?: string } {
  const parts = name.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return { fn: parts[0], ln: parts.length > 1 ? parts[parts.length - 1] : undefined };
}

export interface CapiEvent {
  eventName: 'Lead' | 'Schedule' | 'Contact';
  eventId: string;
  sourceUrl: string;
  email?: string | null;
  phone?: string | null;
  name?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  /** Cookies del píxel (_fbp, _fbc) que manda el navegador */
  fbp?: string | null;
  fbc?: string | null;
  customData?: Record<string, unknown>;
}

export function capiConfigured(): boolean {
  return !!(process.env.META_CAPI_TOKEN?.trim() && (process.env.NEXT_PUBLIC_META_PIXEL_ID || process.env.META_PIXEL_ID || '').trim());
}

/** Construye el cuerpo del evento (separado para poder probarlo sin red). */
export function capiPayload(e: CapiEvent, now = new Date()) {
  const user: Record<string, unknown> = {};
  if (e.email) user.em = [sha(normalizeEmail(e.email))];
  if (e.phone) {
    const p = normalizePhone(e.phone);
    if (p.length >= 8) user.ph = [sha(p)];
  }
  if (e.name) {
    const { fn, ln } = splitName(e.name);
    if (fn) user.fn = [sha(fn)];
    if (ln) user.ln = [sha(ln)];
  }
  if (e.ip) user.client_ip_address = e.ip;
  if (e.userAgent) user.client_user_agent = e.userAgent;
  if (e.fbp && /^fb\.\d\.\d+\.\d+$/.test(e.fbp)) user.fbp = e.fbp;
  if (e.fbc && /^fb\.\d\.\d+\..+$/.test(e.fbc) && e.fbc.length < 500) user.fbc = e.fbc;

  return {
    data: [
      {
        event_name: e.eventName,
        event_time: Math.floor(now.getTime() / 1000),
        event_id: e.eventId,
        action_source: 'website',
        event_source_url: e.sourceUrl,
        user_data: user,
        ...(e.customData ? { custom_data: e.customData } : {}),
      },
    ],
    ...(process.env.META_CAPI_TEST_CODE?.trim() ? { test_event_code: process.env.META_CAPI_TEST_CODE.trim() } : {}),
  };
}

/** Envía el evento. Nunca lanza: un fallo de Meta no puede tumbar el alta del lead. */
export async function sendCapiEvent(e: CapiEvent): Promise<boolean> {
  if (!capiConfigured()) return false;
  const pixelId = (process.env.NEXT_PUBLIC_META_PIXEL_ID || process.env.META_PIXEL_ID || '').trim();
  try {
    const res = await fetch(`${GRAPH}/${pixelId}/events?access_token=${encodeURIComponent(process.env.META_CAPI_TOKEN!.trim())}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(capiPayload(e)),
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) {
      const detail = await res.json().catch(() => ({}));
      console.error('Meta CAPI:', res.status, detail?.error?.message || '');
      return false;
    }
    return true;
  } catch (err) {
    console.error('Meta CAPI: no se pudo enviar', err);
    return false;
  }
}

/**
 * Prueba firmada de que quien reserva la llamada es quien acaba de enviar el formulario de ese lead,
 * para que nadie pueda cambiar el estado de un lead ajeno solo con su id.
 */
export function leadToken(leadId: string): string {
  const secret = process.env.ENCRYPTION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  return crypto.createHmac('sha256', secret).update(`lead-booking:${leadId}`).digest('hex').slice(0, 32);
}

export function validLeadToken(leadId: string, token: unknown): boolean {
  if (typeof token !== 'string' || token.length !== 32) return false;
  const expected = leadToken(leadId);
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(token));
}
