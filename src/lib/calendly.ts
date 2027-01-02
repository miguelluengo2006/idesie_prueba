/**
 * Calendly: piezas sin red ni base de datos (enlaces de reserva, referencias al lead y lectura de lo que devuelve
 * la API). La sincronización está en calendlyServer.ts.
 */
import crypto from 'crypto';

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const REF_RE = new RegExp(`^(${UUID})\\.([0-9a-f]{16})$`, 'i');

function refSig(leadId: string): string {
  const secret = process.env.ENCRYPTION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  return crypto.createHmac('sha256', secret).update(`calendly-ref:${leadId.toLowerCase()}`).digest('hex').slice(0, 16);
}

/** Lo que viaja en utm_content para que la reserva vuelva al lead aunque ponga otro email. Va firmado. */
export function calendlyRef(leadId: string): string {
  return `${leadId.toLowerCase()}.${refSig(leadId)}`;
}

/** El lead de una referencia, si la firma es buena. */
export function leadFromRef(ref: unknown): string | null {
  const m = typeof ref === 'string' ? REF_RE.exec(ref.trim()) : null;
  if (!m) return null;
  const a = Buffer.from(refSig(m[1]));
  const b = Buffer.from(m[2].toLowerCase());
  return a.length === b.length && crypto.timingSafeEqual(a, b) ? m[1].toLowerCase() : null;
}

/** La web solo acepta URIs de reservas de Calendly; las del widget llegan como calendly.com/api/v2/… */
export function apiUrl(uri: string): string | null {
  const m = new RegExp(`^https://(?:api\\.calendly\\.com|calendly\\.com/api/v2)/(scheduled_events/[0-9A-Za-z-]{6,64}(?:/invitees/[0-9A-Za-z-]{6,64})?)$`).exec(uri.trim());
  return m ? `https://api.calendly.com/${m[1]}` : null;
}

export type CalendlyPrefill = {
  name?: string | null;
  email?: string | null;
  /** Teléfono: rellena la ubicación «te llamamos» y la primera pregunta si es la del teléfono */
  phone?: string | null;
  leadId?: string | null;
  /** De dónde viene la reserva (landing, agendar-llamada, whatsapp…) */
  source?: string;
  campaign?: string | null;
  embed?: boolean;
};

/** Enlace de reserva con los datos ya puestos. `embed`: para el widget dentro de la web. */
export function bookingLink(schedulingUrl: string, p: CalendlyPrefill = {}): string {
  const u = new URL(schedulingUrl);
  const set = (k: string, v: string | null | undefined) => {
    const s = (v || '').trim();
    if (s) u.searchParams.set(k, s.slice(0, 200));
  };
  set('name', p.name);
  set('email', p.email);
  if (p.phone) {
    set('location', p.phone);
    set('a1', p.phone);
  }
  set('utm_source', p.source || 'web');
  set('utm_medium', 'idesie');
  set('utm_campaign', p.campaign);
  if (p.leadId) set('utm_content', calendlyRef(p.leadId));
  if (p.embed) {
    u.searchParams.set('embed_type', 'Inline');
    u.searchParams.set('embed_domain', 'www.idesie.com');
    u.searchParams.set('hide_gdpr_banner', '1');
    u.searchParams.set('primary_color', '006cff');
  }
  return u.toString();
}

export type CalendlyLocation = { type?: string; location?: string | null; join_url?: string | null; status?: string } | null | undefined;

export type CalendlyEvent = {
  uri: string;
  name?: string;
  status: 'active' | 'canceled' | string;
  start_time: string;
  end_time?: string;
  event_type?: string;
  location?: CalendlyLocation;
  updated_at?: string;
  cancellation?: { canceled_by?: string; reason?: string | null; canceler_type?: string } | null;
};

export type CalendlyInvitee = {
  uri: string;
  email: string;
  name: string;
  status: 'active' | 'canceled' | string;
  timezone?: string | null;
  event?: string;
  tracking?: Partial<Record<'utm_campaign' | 'utm_source' | 'utm_medium' | 'utm_content' | 'utm_term' | 'salesforce_uuid', string | null>> | null;
  text_reminder_number?: string | null;
  rescheduled?: boolean;
  old_invitee?: string | null;
  new_invitee?: string | null;
  cancel_url?: string | null;
  reschedule_url?: string | null;
  questions_and_answers?: { question: string; answer: string; position?: number }[] | null;
  cancellation?: { canceled_by?: string; reason?: string | null; canceler_type?: string } | null;
};

/** Enlace de la videollamada si el evento la tiene (Google Meet, Zoom, Teams…). */
export function joinUrl(loc: CalendlyLocation): string | null {
  const u = loc?.join_url || (loc?.type === 'custom' && /^https:\/\//.test(loc.location || '') ? loc.location : null);
  return typeof u === 'string' && /^https:\/\/[^\s]+$/.test(u) ? u : null;
}

const PHONE_Q = /tel[eé]fono|m[oó]vil|celular|whatsapp|phone/i;

/** El teléfono que dejó en Calendly: la ubicación «te llamamos», el de los SMS o la pregunta del teléfono. */
export function inviteePhone(inv: CalendlyInvitee, ev?: CalendlyEvent | null): string | null {
  const candidates = [
    ev?.location?.type === 'outbound_call' ? ev.location.location : null,
    inv.text_reminder_number,
    ...(inv.questions_and_answers || []).filter((q) => PHONE_Q.test(q.question || '')).map((q) => q.answer),
  ];
  for (const c of candidates) {
    const s = String(c || '').replace(/[^\d+]/g, '');
    if (s.replace(/\D/g, '').length >= 7) return s.startsWith('+') || s.startsWith('00') ? s.replace(/^00/, '+') : s;
  }
  return null;
}

/** Las respuestas a sus preguntas, para la nota del lead (sin el teléfono, que ya va en su campo). */
export function inviteeAnswers(inv: CalendlyInvitee): string[] {
  return (inv.questions_and_answers || [])
    .filter((q) => q.answer && !PHONE_Q.test(q.question || ''))
    .map((q) => `${q.question.trim().replace(/[:?¿]+$/, '')}: ${String(q.answer).trim()}`.slice(0, 300));
}

/** Con CALENDLY_TOKEN en Vercel las llamadas se reservan en Calendly (Gisella manda el enlace en vez de proponer horas). */
export const calendlyOn = () => (process.env.CALENDLY_TOKEN?.trim().length || 0) > 20;
