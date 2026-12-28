import { describe, expect, it } from 'vitest';
import { OTHER_COUNTRY, PHONE_COUNTRIES, fullPhone, phoneProblem, splitPhone } from '../phoneCountries';
import { waRecipient } from '../phone';

describe('teléfono con país de la lista', () => {
  it('sale siempre un número al que se puede escribir', () => {
    for (const c of PHONE_COUNTRIES) for (const n of c.len) {
      const typed = '3'.repeat(n);
      expect(phoneProblem(c.code, typed)).toBeNull();
      expect(waRecipient(fullPhone(c.code, typed))).toMatch(new RegExp(`^${c.dial}`));
    }
    expect(new Set(PHONE_COUNTRIES.map((c) => c.code)).size).toBe(PHONE_COUNTRIES.length);
  });
  it('arregla cómo se marca dentro de cada país', () => {
    expect(fullPhone('AR', '011 15 5555-6666')).toBe('+54 91155556666');
    expect(fullPhone('AR', '0341 15 555 6666')).toBe('+54 93415556666');
    expect(fullPhone('AR', '11 5555 6666')).toBe('+54 91155556666');
    expect(fullPhone('AR', '9 11 5555 6666')).toBe('+54 91155556666');
    expect(fullPhone('MX', '044 55 5555 6666')).toBe('+52 5555556666');
    expect(fullPhone('MX', '1 55 5555 6666')).toBe('+52 5555556666');
    expect(fullPhone('EC', '099 555 6666')).toBe('+593 995556666');
    expect(fullPhone('CO', '57 300 555 6666')).toBe('+57 3005556666');
    expect(fullPhone('ES', '600 000 000')).toBe('+34 600000000');
    expect(fullPhone('ES', ' ')).toBe('');
  });
  it('reconoce el país de un número pegado, y lo que sale se puede volver a leer', () => {
    expect(splitPhone('+593 99 555 6666')).toEqual({ code: 'EC', national: '995556666' });
    expect(splitPhone('0057 300 555 6666')).toEqual({ code: 'CO', national: '3005556666' });
    expect(splitPhone('+54 91155556666')).toEqual({ code: 'AR', national: '1155556666' });
    expect(splitPhone('+1 809 555 6666', 'DO')?.code).toBe('DO');
    expect(splitPhone('300 555 6666')).toBeNull();
  });
  it('explica lo que falta', () => {
    expect(phoneProblem('', '300')).toContain('Elige tu país');
    expect(phoneProblem('CO', '')).toBe('Escribe tu teléfono.');
    expect(phoneProblem('CO', '300 555')).toBe('Un móvil de Colombia tiene 10 cifras. Revísalo.');
    expect(phoneProblem(OTHER_COUNTRY, '30055566')).toContain('empezando por +');
    expect(phoneProblem(OTHER_COUNTRY, '+81 90 5555 6666')).toBeNull();
  });
});
