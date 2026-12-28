/**
 * Teléfonos con país elegido de una lista: así el número siempre llega con prefijo y se le puede escribir por WhatsApp.
 * Puro: lo usan los formularios. `len` son las cifras del móvil sin prefijo ni ceros delante.
 */
export interface PhoneCountry { code: string; name: string; dial: string; len: number[] }

const c = (code: string, name: string, dial: string, ...len: number[]): PhoneCountry => ({ code, name, dial, len });

/** Primero los países de donde vienen más alumnos; después, por orden alfabético. */
export const PHONE_COUNTRIES: PhoneCountry[] = [
  c('ES', 'España', '34', 9), c('MX', 'México', '52', 10), c('CO', 'Colombia', '57', 10), c('AR', 'Argentina', '54', 10),
  c('DE', 'Alemania', '49', 10, 11), c('AD', 'Andorra', '376', 6), c('BE', 'Bélgica', '32', 9), c('BO', 'Bolivia', '591', 8), c('BR', 'Brasil', '55', 11),
  c('CA', 'Canadá', '1', 10), c('CL', 'Chile', '56', 9), c('CR', 'Costa Rica', '506', 8), c('CU', 'Cuba', '53', 8), c('EC', 'Ecuador', '593', 9),
  c('SV', 'El Salvador', '503', 8), c('US', 'Estados Unidos', '1', 10), c('FR', 'Francia', '33', 9), c('GT', 'Guatemala', '502', 8),
  c('GQ', 'Guinea Ecuatorial', '240', 9), c('HN', 'Honduras', '504', 8), c('IE', 'Irlanda', '353', 9), c('IT', 'Italia', '39', 9, 10), c('MA', 'Marruecos', '212', 9),
  c('NI', 'Nicaragua', '505', 8), c('NL', 'Países Bajos', '31', 9), c('PA', 'Panamá', '507', 8), c('PY', 'Paraguay', '595', 9), c('PE', 'Perú', '51', 9),
  c('PT', 'Portugal', '351', 9), c('PR', 'Puerto Rico', '1', 10), c('GB', 'Reino Unido', '44', 10), c('DO', 'República Dominicana', '1', 10), c('RO', 'Rumanía', '40', 9),
  c('CH', 'Suiza', '41', 9), c('UY', 'Uruguay', '598', 8), c('VE', 'Venezuela', '58', 10),
];
export const OTHER_COUNTRY = 'OTHER';
export const phoneCountry = (code: string) => PHONE_COUNTRIES.find((x) => x.code === code);

/** Quita lo que se marca solo dentro del país: ceros delante, el 15 de Argentina, el 044/045/1 de México o el prefijo repetido. */
export function nationalDigits(country: PhoneCountry, typed: string): string {
  let d = typed.replace(/\D/g, '');
  const fits = (x: string) => country.len.includes(x.length);
  if (fits(d) && !d.startsWith('0')) return d;
  if (d.startsWith(country.dial) && fits(d.slice(country.dial.length))) return d.slice(country.dial.length);
  d = d.replace(/^0+/, '');
  if (country.code === 'MX' && !fits(d)) d = d.replace(/^(?:44|45|1)(?=\d{10}$)/, '');
  if (country.code === 'AR') {
    d = d.replace(/^(?:549|54)(?=\d{10}$)/, '').replace(/^9(?=\d{10}$)/, '');
    // «11 15 5555 6666»: el 15 va detrás del código de área (2 a 4 cifras) y no se usa desde fuera
    if (d.length === 12) for (const at of [2, 3, 4]) if (d.slice(at, at + 2) === '15') { d = d.slice(0, at) + d.slice(at + 2); break; }
  }
  return d;
}

/** Número completo con prefijo («+57 3000000000»). En Argentina WhatsApp pide un 9 tras el prefijo. Vacío si no hay cifras. */
export function fullPhone(code: string, typed: string): string {
  if (!/\d/.test(typed)) return '';
  const country = phoneCountry(code);
  if (!country) return typed.trim();
  const n = nationalDigits(country, typed);
  return `+${country.dial} ${country.code === 'AR' && n.length === 10 ? '9' : ''}${n}`;
}

/** De un número completo (pegado, autocompletado o guardado) al país y las cifras. Con +1 no se sabe cuál es: se respeta el elegido. */
export function splitPhone(value: string, current = ''): { code: string; national: string } | null {
  const raw = value.trim();
  if (!/^(\+|00)/.test(raw)) return null;
  const d = raw.replace(/^00/, '').replace(/\D/g, '');
  const match = PHONE_COUNTRIES.filter((x) => d.startsWith(x.dial)).sort((a, b) => b.dial.length - a.dial.length || Number(b.code === current) - Number(a.code === current) || Number(b.code === 'US') - Number(a.code === 'US'))[0];
  if (!match) return null;
  return { code: match.code, national: nationalDigits(match, d.slice(match.dial.length)) };
}

/** Qué falla en el teléfono, o null si está bien. */
export function phoneProblem(code: string, typed: string): string | null {
  if (!code) return 'Elige tu país en la lista.';
  const digits = typed.replace(/\D/g, '');
  if (!digits) return 'Escribe tu teléfono.';
  const country = phoneCountry(code);
  if (!country) return /^(\+|00)/.test(typed.trim()) && digits.length >= 9 && digits.length <= 15 ? null : 'Escríbelo con el prefijo de tu país delante, empezando por +.';
  if (country.len.includes(nationalDigits(country, typed).length)) return null;
  return `Un móvil de ${country.name} tiene ${country.len.join(country.len.includes(11) ? ' u ' : ' o ')} cifras. Revísalo.`;
}
