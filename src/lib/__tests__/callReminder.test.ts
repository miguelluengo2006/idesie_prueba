import { describe, expect, it } from 'vitest';
import { reminderDue, reminderParams } from '@/lib/setter/engine';

const NOW = Date.parse('2026-12-21T08:30:00Z'); // 9:30 en Madrid, cuando corre la tarea de la mañana
const h = (n: number) => new Date(NOW + n * 3600000).toISOString();

describe('reminderDue', () => {
  it('avisa de las llamadas de las próximas 2 a 30 horas', () => {
    expect(reminderDue({ status: 'new', call_at: h(5), answers: {} }, NOW)).toBe(true);
    expect(reminderDue({ status: 'contacted', call_at: h(26), answers: {} }, NOW)).toBe(true);
    expect(reminderDue({ status: 'new', call_at: h(1), answers: {} }, NOW)).toBe(false);
    expect(reminderDue({ status: 'new', call_at: h(40), answers: {} }, NOW)).toBe(false);
  });
  it('una sola vez por llamada, y otra si la cambia', () => {
    expect(reminderDue({ status: 'new', call_at: h(5), answers: { call_reminder: h(5) } }, NOW)).toBe(false);
    expect(reminderDue({ status: 'new', call_at: h(6), answers: { call_reminder: h(5) } }, NOW)).toBe(true);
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
