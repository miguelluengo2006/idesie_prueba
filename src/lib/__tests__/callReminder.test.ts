import { describe, expect, it } from 'vitest';
import { isQuietHour, reminderDue, reminderParams, reminderText } from '@/lib/setter/engine';

const NOW = Date.parse('2026-12-21T08:30:00Z'); // 9:30 en Madrid, cuando corre la tarea de la mañana
const h = (n: number) => new Date(NOW + n * 3600000).toISOString();

describe('reminderDue', () => {
  it('avisa entre 3 h y 45 min antes de la llamada', () => {
    expect(reminderDue({ status: 'new', call_at: h(2.5), answers: {} }, NOW)).toBe(true);
    expect(reminderDue({ status: 'contacted', call_at: h(1), answers: {} }, NOW)).toBe(true);
    expect(reminderDue({ status: 'new', call_at: h(0.5), answers: {} }, NOW)).toBe(false);
    expect(reminderDue({ status: 'new', call_at: h(5), answers: {} }, NOW)).toBe(false);
  });
  it('una sola vez por llamada, y otra si la cambia', () => {
    expect(reminderDue({ status: 'new', call_at: h(2), answers: { call_reminder: h(2) } }, NOW)).toBe(false);
    expect(reminderDue({ status: 'new', call_at: h(2), answers: { call_reminder: h(5) } }, NOW)).toBe(true);
  });
  it('no a leads cerrados ni sin llamada', () => {
    expect(reminderDue({ status: 'lost', call_at: h(5), answers: {} }, NOW)).toBe(false);
    expect(reminderDue({ status: 'enrolled', call_at: h(5), answers: {} }, NOW)).toBe(false);
    expect(reminderDue({ status: 'new', call_at: null, answers: {} }, NOW)).toBe(false);
  });
});

describe('reminderParams', () => {
  it('nombre, día y hora en la zona del lead', () => {
    expect(reminderParams({ name: 'ana pérez', phone: '+573001234567', answers: {}, call_at: '2026-12-21T16:00:00.000Z' })).toEqual([
      'Ana',
      'lunes 21 de diciembre',
      '11:00 (hora de Colombia)',
    ]);
    expect(reminderParams({ name: '', phone: '+34600000000', answers: {}, call_at: '2026-12-21T16:00:00.000Z' })[2]).toBe('17:00 (hora de Madrid)');
  });
});

describe('reminderText', () => {
  it('con enlace de Meet y «hoy» si es el mismo día', () => {
    const t = reminderText({ name: 'Ana', phone: '+573001234567', answers: { meet: { event_id: 'e', url: 'https://meet.google.com/abc-defg-hij' } }, call_at: '2026-12-21T16:00:00.000Z' }, Date.parse('2026-12-21T14:00:00Z'));
    expect(t).toBe('Hola Ana, te recuerdo la llamada con el equipo de admisiones hoy a las 11:00 (hora de Colombia). Es por videollamada, entra desde aquí: https://meet.google.com/abc-defg-hij');
  });
  it('sin Meet, por teléfono', () => {
    expect(reminderText({ name: 'Luis', phone: '+34600000000', answers: {}, call_at: '2026-12-22T09:00:00.000Z' }, Date.parse('2026-12-21T22:30:00Z'))).toContain('el martes 22 de diciembre a las 10:00 (hora de Madrid). Te llamamos a este número.');
  });
});

describe('isQuietHour', () => {
  it('de 21 a 9 en la hora de la persona', () => {
    expect(isQuietHour('America/Bogota', Date.parse('2026-12-21T08:30:00Z'))).toBe(true); // 3:30 en Bogotá
    expect(isQuietHour('America/Bogota', Date.parse('2026-12-21T16:00:00Z'))).toBe(false);
    expect(isQuietHour('Europe/Madrid', Date.parse('2026-12-21T08:30:00Z'))).toBe(false);
    expect(isQuietHour('Europe/Madrid', Date.parse('2026-12-21T21:30:00Z'))).toBe(true);
  });
});

import { meetCode } from '@/lib/setter/engine';
describe('meetCode', () => {
  it('saca el código de la sala de Meet', () => {
    expect(meetCode('https://meet.google.com/abc-defg-hij')).toBe('abc-defg-hij');
    expect(meetCode('https://meet.google.com/abc-defg-hij?authuser=0')).toBe('abc-defg-hij');
    expect(meetCode('https://evil.com/meet.google.com/abc')).toBeNull();
    expect(meetCode(null)).toBeNull();
  });
});
