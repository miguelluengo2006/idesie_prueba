import { describe, expect, it } from 'vitest';
import { hourSpan, lanes, madridHours, weekOf } from '@/lib/dayLine';

describe('línea del día y semana', () => {
  it('usa la hora de Madrid, también en verano', () => {
    expect(madridHours('2026-12-28T16:30:00Z')).toBe(17.5);
    expect(madridHours('2026-07-01T16:30:00Z')).toBe(18.5);
  });
  it('amplía la jornada si hay una llamada fuera', () => {
    expect(hourSpan([])).toEqual({ from: 9, to: 20 });
    expect(hourSpan([8.5, 21.5])).toEqual({ from: 8, to: 22 });
  });
  it('separa en filas solo lo que se pisa', () => {
    expect(lanes([17, 17.5, 19], 1.4)).toEqual({ lane: [0, 1, 0], count: 2 });
    expect(lanes([], 1)).toEqual({ lane: [], count: 1 });
  });
  it('la semana va de lunes a domingo', () => {
    expect(weekOf('2027-01-03')).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']);
    expect(weekOf('2026-12-28', 1)[0]).toBe('2027-01-04');
  });
});
