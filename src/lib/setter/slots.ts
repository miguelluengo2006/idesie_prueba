/**
 * Huecos libres para la llamada, contados a Gisella en la hora de la persona. Sin red ni base de datos: se prueba aparte.
 * Los huecos salen de la misma disponibilidad que la página de reserva de la web (CRM → Llamadas → horario).
 */
import { BOOKING_COUNTRIES, BOOKING_TZ, countryByCode, countryFromPhone, countryFromTz, countryShortName, dayKeyIn, formatDateIn, formatTimeIn, isReasonableLocalHour, isValidTz, type BookingCountry } from '@/lib/booking';

const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

/** País por lo que la persona ha escrito («Colombia», «mexico», «Perú»…). */
export function countryFromText(text: unknown): BookingCountry | undefined {
  if (typeof text !== 'string' || !text.trim()) return undefined;
  const t = norm(text);
  if (/canari|tenerife|las palmas|gran canaria/.test(t)) return countryByCode('IC');
  if (/espana|madrid|spain/.test(t)) return countryByCode('ES');
  if (/estados unidos|eeuu|usa\b/.test(t)) return countryByCode('US');
  if (/dominicana/.test(t)) return countryByCode('DO');
  return BOOKING_COUNTRIES.find((c) => {
    const name = norm(countryShortName(c) || c.name);
    return t === name || t.includes(name);
  });
}

/** WhatsApp guarda el número con +; algunos leads de la web lo tienen sin prefijo y entonces no se adivina. */
function phoneWithPlus(phone: string | null | undefined): string | null {
  const raw = (phone || '').trim();
  if (!raw) return null;
  if (raw.startsWith('+') || raw.startsWith('00')) return raw;
  const digits = raw.replace(/\D/g, '');
  return digits.length >= 11 ? `+${digits}` : null;
}

/** Zona horaria de la persona: la que eligió al reservar, la del país que dijo, la de su prefijo o, si no, Madrid. */
export function leadTimeZone(lead: { phone: string | null; answers: any }, paisHint?: unknown): { tz: string; country: BookingCountry | undefined; known: boolean } {
  const hinted = countryFromText(paisHint);
  if (hinted) return { tz: hinted.tz, country: hinted, known: true };
  const saved = lead.answers?.booking?.tz;
  if (isValidTz(saved)) return { tz: saved, country: countryByCode(lead.answers?.booking?.country) || countryFromTz(saved), known: true };
  const said = countryFromText(lead.answers?.setter?.pais);
  if (said) return { tz: said.tz, country: said, known: true };
  const byPhone = countryFromPhone(phoneWithPlus(lead.phone));
  if (byPhone) return { tz: byPhone.tz, country: byPhone, known: true };
  return { tz: BOOKING_TZ, country: countryByCode('ES'), known: false };
}

/**
 * Lista para el modelo: por día (en la hora de la persona), cada hueco con su hora local, la de Madrid y el instante
 * exacto que hay que pasar a agendar_llamada. `day` (YYYY-MM-DD en su zona) enseña solo ese día.
 */
export function slotMenu(
  slots: string[],
  tz: string,
  opts: { day?: string; days?: number; perDay?: number; placeName?: string | null } = {}
): string {
  const { day, days = 4, perDay = 8, placeName } = opts;
  const usable = slots.filter((s) => isReasonableLocalHour(s, tz));
  const byDay = new Map<string, string[]>();
  for (const s of usable) {
    const k = dayKeyIn(s, tz);
    if (day && k !== day) continue;
    const list = byDay.get(k) || [];
    list.push(s);
    byDay.set(k, list);
  }
  const place = tz === BOOKING_TZ ? 'hora de Madrid' : `hora de ${placeName || tz}`;
  if (!byDay.size) {
    return day ? `No queda ningún hueco libre ese día (${day}). Mira otros días sin indicar «dia».` : 'Ahora mismo no hay huecos libres en las próximas semanas. Pasa la conversación a una persona.';
  }
  const lines: string[] = [`Huecos libres de 30 minutos, en ${place}${tz === BOOKING_TZ ? '' : ' (entre paréntesis, la de Madrid)'}. Para reservar usa el valor de «inicio» tal cual:`];
  const keys = [...byDay.keys()].slice(0, day ? 1 : days);
  for (const k of keys) {
    const list = byDay.get(k)!;
    const shown = day ? list : list.slice(0, perDay);
    lines.push(`\n${formatDateIn(list[0], tz)}:`);
    for (const s of shown) {
      const madrid = tz === BOOKING_TZ ? '' : ` (${formatTimeIn(s, BOOKING_TZ)} en Madrid)`;
      lines.push(`- ${formatTimeIn(s, tz)}${madrid} · inicio: ${s}`);
    }
    if (shown.length < list.length) lines.push(`- y ${list.length - shown.length} horas más ese día (pide ese día con «dia»: ${k})`);
  }
  if (byDay.size > keys.length) lines.push(`\nHay más días con huecos después; pídelos con «dia» (formato AAAA-MM-DD).`);
  return lines.join('\n');
}
