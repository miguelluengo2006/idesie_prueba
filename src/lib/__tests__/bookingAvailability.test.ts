import { describe, it, expect } from 'vitest';
import {
  sanitizeAvailability,
  freeSlots,
  countryFromPhone,
  countryFromTz,
  isReasonableLocalHour,
  isValidTz,
  formatTimeIn,
  getSlotsForDay,
  DEFAULT_AVAILABILITY,
} from '../booking';

// Lunes 14 dic 2026, 08:00 en Madrid (UTC+1)
const NOW = new Date('2026-12-14T07:00:00Z');

describe('sanitizeAvailability', () => {
  it('keeps only offered half-hour slots, sorted and unique, and valid dates', () => {
    const a = sanitizeAvailability({
      weekly: { '1': ['17:00', '10:00', '10:00', '10:15', 'x', '23:00'], '9': ['10:00'] },
      blockedDates: ['2026-12-25', 'mañana', '2026-12-25'],
    });
    expect(a.weekly).toEqual({ '1': ['10:00', '17:00'] });
    expect(a.blockedDates).toEqual(['2026-12-25']);
  });
  it('copes with garbage', () => {
    expect(sanitizeAvailability(null)).toEqual({ weekly: {}, blockedDates: [] });
  });
});

describe('freeSlots', () => {
  it('drops taken instants and closed days', () => {
    const avail = { weekly: { '1': ['16:00', '17:00'], '2': ['16:00'] }, blockedDates: ['2026-12-15'] };
    const taken = new Set([new Date('2026-12-14T15:00:00Z').getTime()]); // lunes 16:00 Madrid
    const slots = freeSlots(NOW, avail, taken, 1);
    expect(slots).toEqual(['2026-12-14T16:00:00.000Z']); // solo lunes 17:00; el martes está cerrado
  });
  it('uses the default weekday schedule when nothing is saved', () => {
    expect(getSlotsForDay('2026-12-19', NOW, DEFAULT_AVAILABILITY)).toEqual([]); // sábado
  });
});

describe('país y hora local', () => {
  it('guesses the country from the phone prefix (longest wins)', () => {
    expect(countryFromPhone('+52 55 1234 5678')?.code).toBe('MX');
    expect(countryFromPhone('0057 300 123 4567')?.code).toBe('CO');
    expect(countryFromPhone('+1 809 555 0000')?.code).toBe('DO');
    expect(countryFromPhone('+1 305 555 0000')?.code).toBe('US');
    expect(countryFromPhone('600 000 000')).toBeUndefined();
  });
  it('maps browser time zones', () => {
    expect(countryFromTz('America/Bogota')?.code).toBe('CO');
    expect(countryFromTz('Asia/Tokyo')).toBeUndefined();
  });
  it('shows Madrid 16:00 as morning in Mexico and hides night hours', () => {
    const at = new Date('2026-12-14T15:00:00Z'); // 16:00 Madrid
    expect(formatTimeIn(at, 'America/Mexico_City')).toBe('09:00');
    expect(isReasonableLocalHour(at, 'America/Mexico_City')).toBe(true);
    const early = new Date('2026-12-14T09:00:00Z'); // 10:00 Madrid = 03:00 México
    expect(isReasonableLocalHour(early, 'America/Mexico_City')).toBe(false);
  });
  it('validates time zone names', () => {
    expect(isValidTz('America/Argentina/Buenos_Aires')).toBe(true);
    expect(isValidTz('Nope/Nowhere')).toBe(false);
    expect(isValidTz('<script>')).toBe(false);
  });
});

describe('countryFromTz aliases', () => {
  it('recognises alternative names browsers use', () => {
    expect(countryFromTz('America/Buenos_Aires')?.code).toBe('AR');
    expect(countryFromTz('America/Argentina/Cordoba')?.code).toBe('AR');
    expect(countryFromTz('America/Monterrey')?.code).toBe('MX');
  });
});
