/**
 * Pago a plazos: calendario de cuotas, avisos y cierre de acceso. Lógica pura (sin base de datos ni red).
 * Las fechas son días naturales de Madrid en formato AAAA-MM-DD.
 */
export const ONLINE_SLUG = 'master-bim-online';
/** Formas de pago del Máster BIM Online (2.500 €): a plazos, o de una vez con el 10 % de descuento. */
export const ONLINE_PLAN = { initialEur: 700, monthlyEur: 150, months: 12, upfrontEur: 2250 };
export const MAX_COUNT = 12;
/** Días desde el vencimiento hasta que toca cerrar el acceso. */
export const CLOSE_AFTER_DAYS = 10;

export type InstallmentStatus = 'pending' | 'claimed' | 'paid' | 'cancelled';
export type PlanStatus = 'active' | 'completed' | 'cancelled';
export type PlanAccess = 'not_started' | 'open' | 'closed';

export interface Installment {
  id: string;
  position: number;
  amountCents: number;
  dueDate: string;
  extendedTo: string | null;
  reference: string;
  status: InstallmentStatus;
  lastNotice: number;
  claimedAt: string | null;
  paidAt: string | null;
}

export const ACCESS_LABEL: Record<PlanAccess, string> = { not_started: 'Sin empezar', open: 'Acceso abierto', closed: 'Acceso cerrado' };

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
export function isDay(v: unknown): v is string {
  if (typeof v !== 'string' || !DAY_RE.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}
export const madridDay = (now: Date = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(now);
export const madridHour = (now: Date = new Date()) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', hour: '2-digit', hourCycle: 'h23' }).format(now));

export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
/** Mismo día del mes siguiente; si no existe (31 de febrero), el último del mes. */
export function addMonths(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10);
}
export const formatDay = (day: string) =>
  new Intl.DateTimeFormat('es-ES', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${day}T00:00:00Z`));

/**
 * Reparte el importe en `count` cuotas mensuales iguales; los céntimos que no cuadran van a la primera.
 * Con pago inicial, este es el primero y las cuotas empiezan un mes después.
 */
export function buildSchedule(totalCents: number, count: number, firstDue: string, initialCents = 0): { position: number; amountCents: number; dueDate: string }[] {
  if (initialCents > 0) {
    return [{ position: 1, amountCents: initialCents, dueDate: firstDue }, ...buildSchedule(totalCents - initialCents, count, firstDue).map((i) => ({ ...i, position: i.position + 1, dueDate: addMonths(firstDue, i.position) }))];
  }
  const base = Math.floor(totalCents / count);
  return Array.from({ length: count }, (_, i) => ({
    position: i + 1,
    amountCents: i === 0 ? totalCents - base * (count - 1) : base,
    dueDate: addMonths(firstDue, i),
  }));
}

export const closeDate = (i: Pick<Installment, 'dueDate' | 'extendedTo'>) => i.extendedTo ?? addDays(i.dueDate, CLOSE_AFTER_DAYS);

export const NOTICE = { none: 0, upcoming: 1, due: 2, late: 3, last: 4, close: 5 } as const;

/** Aviso que corresponde hoy a una cuota sin pagar (0 = todavía ninguno). Si se saltó alguno, solo cuenta el último. */
export function noticeFor(i: Pick<Installment, 'dueDate' | 'extendedTo' | 'status'>, today: string): number {
  if (i.status !== 'pending') return NOTICE.none;
  const close = closeDate(i);
  if (today >= close) return NOTICE.close;
  if (today >= addDays(close, -3) && today > i.dueDate) return NOTICE.last;
  if (today >= addDays(close, -7) && today > i.dueDate) return NOTICE.late;
  if (today >= i.dueDate) return NOTICE.due;
  if (today >= addDays(i.dueDate, -3)) return NOTICE.upcoming;
  return NOTICE.none;
}

/** ¿El primer pago es una entrada? Lo es si supera a la última cuota en más que los céntimos del redondeo. */
export function hasInitial(list: { position: number; amountCents: number }[]): boolean {
  if (list.length < 2) return false;
  const s = [...list].sort((a, b) => a.position - b.position);
  return s[0].position === 1 && s[0].amountCents - s[s.length - 1].amountCents > 100;
}
/** «Pago inicial», «Cuota 3 de 12» o «Pago»: el nombre de cada pago dentro de su plan. */
export function installmentName(position: number, list: { position: number; amountCents: number }[]): string {
  if (list.length === 1) return 'Pago';
  const ini = hasInitial(list) ? 1 : 0;
  return ini && position === 1 ? 'Pago inicial' : `Cuota ${position - ini} de ${list.length - ini}`;
}

const byPosition = <T extends { position: number }>(l: T[]) => [...l].sort((a, b) => a.position - b.position);

/** La cuota que toca pagar: la más antigua sin pagar. */
export const nextInstallment = <T extends Pick<Installment, 'position' | 'status'>>(list: T[]): T | null =>
  byPosition(list).find((i) => i.status === 'pending' || i.status === 'claimed') ?? null;

/** ¿Hay alguna cuota que ya ha llegado a su fecha de cierre? Las que están en revisión no cuentan. */
export const mustClose = (list: Installment[], today: string) => list.some((i) => noticeFor(i, today) === NOTICE.close);

export const overdueCount = (list: Installment[], today: string) => list.filter((i) => i.status === 'pending' && i.dueDate < today).length;

export function planTotals(list: Pick<Installment, 'status' | 'amountCents'>[]) {
  const live = list.filter((i) => i.status !== 'cancelled');
  const paid = live.filter((i) => i.status === 'paid');
  const sum = (l: { amountCents: number }[]) => l.reduce((s, i) => s + i.amountCents, 0);
  return { count: live.length, paidCount: paid.length, totalCents: sum(live), paidCents: sum(paid) };
}

export const isInstallmentReference = (v: unknown): v is string => typeof v === 'string' && /^CUO-[A-Z0-9]{12}-\d{1,2}$/.test(v);
export const isPlanToken = (v: unknown): v is string => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v);

export interface PlanInput { firstName: string; lastName: string; email: string; phone: string; totalCents: number; count: number; firstDue: string; initialCents?: number }

export function validatePlan(i: PlanInput, today: string): string | null {
  if (!i.firstName.trim()) return 'Escribe el nombre del alumno.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(i.email) || i.email.length > 200) return 'El email no es válido.';
  if (!Number.isInteger(i.totalCents) || i.totalCents < 1000 || i.totalCents > 2_000_000) return 'El importe pendiente no es válido.';
  if (!Number.isInteger(i.count) || i.count < 1 || i.count > MAX_COUNT) return `El número de cuotas debe estar entre 1 y ${MAX_COUNT}.`;
  const initial = i.initialCents ?? 0;
  if (!Number.isInteger(initial) || initial < 0 || i.totalCents - initial < i.count * 100) return 'El pago inicial no es válido.';
  if (!isDay(i.firstDue)) return 'Elige la fecha de la primera cuota.';
  if (i.firstDue < today) return 'La primera cuota no puede tener una fecha pasada.';
  if (i.firstDue > addDays(today, 366)) return 'La primera cuota está demasiado lejos.';
  return null;
}
