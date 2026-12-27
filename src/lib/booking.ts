/**
 * Call booking rules shared by the public booking form and the API.
 * Slots are wall-clock times in BOOKING_TZ so they stay correct across DST.
 */

export const BOOKING_TZ = 'Europe/Madrid';

/** Enlace público para reservar la llamada directamente (el que se comparte por WhatsApp, email o redes). */
export const BOOKING_PATH = '/agendar-llamada';

/** Enlace de reserva con el programa que le interesa («?interes=Máster BIM»), para que llegue apuntado al CRM. */
export function bookingHref(interest?: string): string {
  return interest ? `${BOOKING_PATH}?interes=${encodeURIComponent(interest.slice(0, 120))}` : BOOKING_PATH;
}
/** Horario por defecto (hora de Madrid) mientras el equipo no lo cambie en CRM → Llamadas. */
export const SLOT_TIMES = ['10:00', '11:00', '12:00', '13:00', '16:00', '17:00', '18:00'];

/**
 * Horario de llamadas: franjas por día de la semana (1 = lunes … 5 = viernes, 6 sábado, 0 domingo),
 * en hora de Madrid, y días cerrados (festivos, vacaciones) como YYYY-MM-DD.
 */
export interface Availability {
  weekly: Record<string, string[]>;
  blockedDates: string[];
}

export const DEFAULT_AVAILABILITY: Availability = {
  weekly: { '1': SLOT_TIMES, '2': SLOT_TIMES, '3': SLOT_TIMES, '4': SLOT_TIMES, '5': SLOT_TIMES },
  blockedDates: [],
};

/** Franjas que se pueden activar en el editor del CRM: cada media hora de 08:00 a 21:30 (hora de Madrid). */
export const SLOT_OPTIONS: string[] = Array.from({ length: 28 }, (_, i) => {
  const m = 8 * 60 + i * 30;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
});

/** Solo franjas válidas, ordenadas y sin repetir; fechas bien formadas. Lo que venga de la base de datos o del CRM pasa por aquí. */
export function sanitizeAvailability(input: any): Availability {
  const weekly: Record<string, string[]> = {};
  for (const d of ['0', '1', '2', '3', '4', '5', '6']) {
    const list = Array.isArray(input?.weekly?.[d]) ? input.weekly[d] : [];
    const clean = Array.from(new Set<string>(list.filter((t: unknown) => typeof t === 'string' && SLOT_OPTIONS.includes(t)))).sort();
    if (clean.length) weekly[d] = clean;
  }
  const blockedDates = Array.isArray(input?.blockedDates)
    ? Array.from(new Set<string>(input.blockedDates.filter((d: unknown) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)))).sort().slice(0, 400)
    : [];
  return { weekly, blockedDates };
}

function slotsOfDate(date: string, avail: Availability): string[] {
  if (avail.blockedDates.includes(date)) return [];
  return avail.weekly[String(dayOfWeek(date))] || [];
}
export const MIN_LEAD_HOURS = 3;
export const BOOKING_DAYS_AHEAD = 21;
export const CALL_DURATION_MIN = 30;

export const NEED_OPTIONS = ['Máster BIM', 'Microcredenciales', 'Certificación AECOMI', 'Formación para mi empresa', 'Consultoría BIM', 'Aún no lo sé'];
export const BUDGET_OPTIONS = ['Hasta 1.500 €', '1.500 – 3.000 €', '3.000 – 5.000 €', 'Más de 5.000 €', 'Sin definir'];
export const TIMELINE_OPTIONS = ['Lo antes posible', 'En 1–3 meses', 'Solo estoy explorando'];

export interface CallAnswers {
  needs: string[];
  budget: string;
  timeline: string;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}$/;

function tzOffsetMinutes(utcMs: number, tz: string): number {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
      .formatToParts(new Date(utcMs))
      .map((p) => [p.type, p.value])
  );
  const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  return (asUtc - utcMs) / 60000;
}

/** Convert a wall-clock date ("2026-10-01") + time ("10:00") in BOOKING_TZ to the real UTC instant. */
export function zonedTimeToUtc(date: string, time: string, tz: string = BOOKING_TZ): Date {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  const off = tzOffsetMinutes(guess, tz);
  let utc = guess - off * 60000;
  // Around a DST change the first offset can be off by an hour — re-check once.
  const off2 = tzOffsetMinutes(utc, tz);
  if (off2 !== off) utc = guess - off2 * 60000;
  return new Date(utc);
}

/** Today's date in BOOKING_TZ as YYYY-MM-DD. */
export function todayInBookingTz(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: BOOKING_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

/** 0 = Sunday … 6 = Saturday, for a calendar date string. */
export function dayOfWeek(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function isWeekday(date: string): boolean {
  const dow = dayOfWeek(date);
  return dow >= 1 && dow <= 5;
}

/** Upcoming bookable dates (Mon–Fri) in BOOKING_TZ, starting today. */
export function getBookableDays(now: Date = new Date(), daysAhead: number = BOOKING_DAYS_AHEAD, avail: Availability = DEFAULT_AVAILABILITY): string[] {
  const start = todayInBookingTz(now);
  const days: string[] = [];
  for (let i = 0; i <= daysAhead; i++) {
    const d = addDays(start, i);
    if (getSlotsForDay(d, now, avail).length > 0) days.push(d);
  }
  return days;
}

/** Slot times still reachable for a date (respects the minimum lead time). */
export function getSlotsForDay(date: string, now: Date = new Date(), avail: Availability = DEFAULT_AVAILABILITY): string[] {
  if (!DATE_RE.test(date)) return [];
  const earliest = now.getTime() + MIN_LEAD_HOURS * 3600 * 1000;
  return slotsOfDate(date, avail).filter((t) => zonedTimeToUtc(date, t).getTime() >= earliest);
}

/**
 * Huecos libres de los próximos días como instantes UTC (ISO), quitando las franjas ya reservadas.
 * `taken` son los instantes de las llamadas existentes (ms desde epoch).
 */
export function freeSlots(now: Date = new Date(), avail: Availability = DEFAULT_AVAILABILITY, taken: Set<number> = new Set(), daysAhead: number = BOOKING_DAYS_AHEAD): string[] {
  const out: string[] = [];
  for (const d of getBookableDays(now, daysAhead, avail)) {
    for (const t of getSlotsForDay(d, now, avail)) {
      const at = zonedTimeToUtc(d, t);
      if (!taken.has(at.getTime())) out.push(at.toISOString());
    }
  }
  return out;
}

/** ¿Este instante es un hueco que se ofrece ahora mismo? (sin mirar si está ocupado) */
export function isOfferedInstant(iso: unknown, now: Date = new Date(), avail: Availability = DEFAULT_AVAILABILITY): Date | null {
  if (typeof iso !== 'string' || iso.length > 40) return null;
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return null;
  return freeSlots(now, avail).includes(at.toISOString()) ? at : null;
}

// Not a discriminated union on purpose: this project doesn't run with strictNullChecks, where that can't narrow.
export interface SlotCheck {
  ok: boolean;
  at?: Date;
  error?: string;
}

/** Full server-side validation of a requested slot. */
export function validateSlot(date: unknown, time: unknown, now: Date = new Date(), avail: Availability = DEFAULT_AVAILABILITY): SlotCheck {
  if (typeof date !== 'string' || typeof time !== 'string' || !DATE_RE.test(date) || !TIME_RE.test(time)) {
    return { ok: false, error: 'Elige un día y una hora válidos' };
  }
  if (Number.isNaN(Date.parse(`${date}T00:00:00Z`)) || !SLOT_OPTIONS.includes(time)) {
    return { ok: false, error: 'Elige un día y una hora válidos' };
  }
  const today = todayInBookingTz(now);
  if (date > addDays(today, BOOKING_DAYS_AHEAD)) {
    return { ok: false, error: 'Ese día aún no está disponible' };
  }
  if (!getSlotsForDay(date, now, avail).includes(time)) {
    return { ok: false, error: 'Esa franja ya no está disponible' };
  }
  return { ok: true, at: zonedTimeToUtc(date, time) };
}

const pad = (n: number) => String(n).padStart(2, '0');

function icsStamp(d: Date): string {
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00Z`;
}

const icsEscape = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** Minimal iCalendar file so people can add the call to their calendar. */
export function buildIcs(opts: { uid: string; start: Date; title: string; description?: string; location?: string }): string {
  const end = new Date(opts.start.getTime() + CALL_DURATION_MIN * 60000);
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Agenda//Llamadas//ES',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${opts.uid}`,
    `DTSTAMP:${icsStamp(new Date())}`,
    `DTSTART:${icsStamp(opts.start)}`,
    `DTEND:${icsStamp(end)}`,
    `SUMMARY:${icsEscape(opts.title)}`,
    opts.description ? `DESCRIPTION:${icsEscape(opts.description)}` : '',
    opts.location ? `LOCATION:${icsEscape(opts.location)}` : '',
    opts.location && /^https:\/\//.test(opts.location) ? `URL:${opts.location}` : '',
    'END:VEVENT',
    'END:VCALENDAR',
  ]
    .filter(Boolean)
    .join('\r\n');
}

/** "viernes, 25 de septiembre" → "Viernes, 25 de septiembre" */
export function formatCallDate(iso: string | Date, opts: { withYear?: boolean } = {}): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  const text = new Intl.DateTimeFormat('es-ES', {
    timeZone: BOOKING_TZ,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    ...(opts.withYear ? { year: 'numeric' } : {}),
  }).format(d);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function formatCallTime(iso: string | Date): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  return new Intl.DateTimeFormat('es-ES', { timeZone: BOOKING_TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);
}

/** Calendar day of an instant in BOOKING_TZ (YYYY-MM-DD) — for grouping calls by day. */
export function callDayKey(iso: string | Date): string {
  return todayInBookingTz(typeof iso === 'string' ? new Date(iso) : iso);
}

/** Only accept answers that match the offered options, so the stored JSON stays clean. */
export function sanitizeAnswers(input: any): CallAnswers {
  const needs = Array.isArray(input?.needs) ? input.needs.filter((n: unknown) => typeof n === 'string' && NEED_OPTIONS.includes(n)) : [];
  const budget = typeof input?.budget === 'string' && BUDGET_OPTIONS.includes(input.budget) ? input.budget : '';
  const timeline = typeof input?.timeline === 'string' && TIMELINE_OPTIONS.includes(input.timeline) ? input.timeline : '';
  return { needs: Array.from(new Set<string>(needs)), budget, timeline };
}

/* ── Países y zonas horarias ─────────────────────────────────────────────────── */

export interface BookingCountry {
  code: string;
  name: string;
  tz: string;
  /** Prefijo telefónico, para adivinar el país por el WhatsApp que ha escrito */
  dial: string;
}

/** España y Latinoamérica (más algún país con alumnos habituales). Con varias zonas, la de la capital. */
export const BOOKING_COUNTRIES: BookingCountry[] = [
  { code: 'ES', name: 'España (península)', tz: 'Europe/Madrid', dial: '34' },
  { code: 'IC', name: 'España (Canarias)', tz: 'Atlantic/Canary', dial: '' },
  { code: 'MX', name: 'México (Ciudad de México)', tz: 'America/Mexico_City', dial: '52' },
  { code: 'CO', name: 'Colombia', tz: 'America/Bogota', dial: '57' },
  { code: 'AR', name: 'Argentina', tz: 'America/Argentina/Buenos_Aires', dial: '54' },
  { code: 'PE', name: 'Perú', tz: 'America/Lima', dial: '51' },
  { code: 'CL', name: 'Chile', tz: 'America/Santiago', dial: '56' },
  { code: 'EC', name: 'Ecuador', tz: 'America/Guayaquil', dial: '593' },
  { code: 'VE', name: 'Venezuela', tz: 'America/Caracas', dial: '58' },
  { code: 'UY', name: 'Uruguay', tz: 'America/Montevideo', dial: '598' },
  { code: 'PY', name: 'Paraguay', tz: 'America/Asuncion', dial: '595' },
  { code: 'BO', name: 'Bolivia', tz: 'America/La_Paz', dial: '591' },
  { code: 'DO', name: 'República Dominicana', tz: 'America/Santo_Domingo', dial: '1809' },
  { code: 'PR', name: 'Puerto Rico', tz: 'America/Puerto_Rico', dial: '1787' },
  { code: 'CR', name: 'Costa Rica', tz: 'America/Costa_Rica', dial: '506' },
  { code: 'PA', name: 'Panamá', tz: 'America/Panama', dial: '507' },
  { code: 'GT', name: 'Guatemala', tz: 'America/Guatemala', dial: '502' },
  { code: 'HN', name: 'Honduras', tz: 'America/Tegucigalpa', dial: '504' },
  { code: 'SV', name: 'El Salvador', tz: 'America/El_Salvador', dial: '503' },
  { code: 'NI', name: 'Nicaragua', tz: 'America/Managua', dial: '505' },
  { code: 'CU', name: 'Cuba', tz: 'America/Havana', dial: '53' },
  { code: 'BR', name: 'Brasil (São Paulo)', tz: 'America/Sao_Paulo', dial: '55' },
  { code: 'US', name: 'Estados Unidos (Miami / Nueva York)', tz: 'America/New_York', dial: '1' },
  { code: 'PT', name: 'Portugal', tz: 'Europe/Lisbon', dial: '351' },
];

/** «México (Ciudad de México)» → «México»: para frases como «hora de México». */
export function countryShortName(c: BookingCountry | undefined | null): string | null {
  return c ? c.name.replace(/\s*\(.*\)$/, '') : null;
}

export function countryByCode(code: unknown): BookingCountry | undefined {
  return BOOKING_COUNTRIES.find((c) => c.code === code);
}

/** País por el prefijo del teléfono (+52 …, 0052 …). El prefijo más largo gana (+1809 antes que +1). */
export function countryFromPhone(phone: string | null | undefined): BookingCountry | undefined {
  const raw = (phone || '').trim();
  if (!raw.startsWith('+') && !raw.startsWith('00')) return undefined;
  const digits = raw.replace(/^00/, '').replace(/\D/g, '');
  return [...BOOKING_COUNTRIES]
    .filter((c) => c.dial && digits.startsWith(c.dial))
    .sort((a, b) => b.dial.length - a.dial.length)[0];
}

/** País por la zona horaria del navegador; si no está en la lista, undefined. */
const TZ_ALIASES: Record<string, string> = {
  'America/Buenos_Aires': 'AR',
  'America/Cordoba': 'AR',
  'America/Monterrey': 'MX',
  'America/Merida': 'MX',
  'America/Bahia_Banderas': 'MX',
  'America/Chihuahua': 'MX',
  'America/Matamoros': 'MX',
  'America/Mazatlan': 'MX',
  'America/Hermosillo': 'MX',
  'America/Tijuana': 'MX',
  'America/Cancun': 'MX',
  'America/Punta_Arenas': 'CL',
  'Europe/Madrid': 'ES',
  'Africa/Ceuta': 'ES',
  'America/Chicago': 'US',
  'America/Los_Angeles': 'US',
  'America/Denver': 'US',
  'America/Phoenix': 'US',
};

export function countryFromTz(tz: string | null | undefined): BookingCountry | undefined {
  if (!tz) return undefined;
  const exact = BOOKING_COUNTRIES.find((c) => c.tz === tz);
  if (exact) return exact;
  const code = TZ_ALIASES[tz] || (tz.startsWith('America/Argentina/') ? 'AR' : undefined);
  return code ? BOOKING_COUNTRIES.find((c) => c.code === code) : undefined;
}

/** Zona horaria válida para Intl (para guardar la del visitante sin fiarse de lo que mande). */
export function isValidTz(tz: unknown): tz is string {
  if (typeof tz !== 'string' || tz.length > 64 || !/^[A-Za-z_]+(\/[A-Za-z0-9_+-]+){0,2}$/.test(tz)) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Fecha (YYYY-MM-DD) de un instante en una zona horaria. */
export function dayKeyIn(iso: string | Date, tz: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(typeof iso === 'string' ? new Date(iso) : iso);
}

/** Hora local (0–23) de un instante en una zona horaria. */
export function hourIn(iso: string | Date, tz: string): number {
  return Number(new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: '2-digit', hourCycle: 'h23' }).format(typeof iso === 'string' ? new Date(iso) : iso));
}

/** Horas razonables para recibir una llamada en tu país: de 7:00 a 22:00. Lo de madrugada no se ofrece. */
export const LOCAL_HOURS = { from: 7, to: 22 };

export function isReasonableLocalHour(iso: string | Date, tz: string): boolean {
  const h = hourIn(iso, tz);
  return h >= LOCAL_HOURS.from && h < LOCAL_HOURS.to;
}

export function formatDateIn(iso: string | Date, tz: string, opts: { withYear?: boolean } = {}): string {
  const text = new Intl.DateTimeFormat('es-ES', {
    timeZone: tz,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    ...(opts.withYear ? { year: 'numeric' } : {}),
  }).format(typeof iso === 'string' ? new Date(iso) : iso);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function formatTimeIn(iso: string | Date, tz: string): string {
  return new Intl.DateTimeFormat('es-ES', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(typeof iso === 'string' ? new Date(iso) : iso);
}
