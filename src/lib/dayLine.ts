import { addDays, dayOfWeek } from '@/lib/booking';

/** Colocar llamadas en el tiempo: la línea de «Hoy» y el calendario de la semana. Sin React, para poder probarlo. */
export function madridHours(iso: string | number | Date): number {
  const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso)).split(':').map(Number);
  return h + m / 60;
}

/** Franja de horas que se enseña: la jornada habitual, ampliada si hay algo fuera. */
export function hourSpan(hours: number[], from = 9, to = 20): { from: number; to: number } {
  return { from: Math.min(from, ...hours.map(Math.floor)), to: Math.min(24, Math.max(to, ...hours.map((h) => Math.floor(h) + 1))) };
}

/** Reparte en filas lo que se pisaría: cada cosa ocupa `width` horas y va a la primera fila libre. */
export function lanes(starts: number[], width: number): { lane: number[]; count: number } {
  const order = starts.map((s, i) => [s, i] as const).sort((a, b) => a[0] - b[0]);
  const ends: number[] = [];
  const lane = new Array<number>(starts.length).fill(0);
  for (const [s, i] of order) {
    let k = ends.findIndex((e) => e <= s + 1e-6);
    if (k < 0) k = ends.length;
    ends[k] = s + width;
    lane[i] = k;
  }
  return { lane, count: Math.max(1, ends.length) };
}

/** Los siete días (lunes a domingo) de la semana de `day`, movida `offset` semanas. */
export function weekOf(day: string, offset = 0): string[] {
  const monday = addDays(day, -((dayOfWeek(day) + 6) % 7) + offset * 7);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}
