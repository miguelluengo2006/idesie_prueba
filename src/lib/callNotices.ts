import type { GisellaSettings } from '@/lib/gisellaSettings';

/** Qué avisos recibe una persona antes de su llamada. Se guarda en `answers.reminders` solo si se cambia a mano. */
export interface CallNotices {
  /** El día antes */
  day: boolean;
  /** Unas horas antes */
  hours: boolean;
  by: GisellaSettings['remindBy'];
  /** Lleva el enlace de la videollamada */
  meet: boolean;
}

export const NOTICE_WAYS: [CallNotices['by'], string][] = [
  ['auto', 'WhatsApp si es gratis; si no, email'],
  ['wa', 'WhatsApp siempre'],
  ['both', 'WhatsApp y email'],
  ['email', 'Solo email'],
];
/** Estas formas usan la plantilla de pago cuando la conversación no está abierta. */
export const usesTemplate = (by: CallNotices['by']) => by === 'wa' || by === 'both';

export const generalNotices = (s: GisellaSettings): CallNotices => ({ day: s.remindDayBefore, hours: s.remindHoursBefore, by: s.remindBy, meet: s.remindMeet });

/** null si no es una elección válida y completa. */
export function parseNotices(v: unknown): CallNotices | null {
  const o = v as CallNotices | null;
  if (!o || typeof o !== 'object' || [o.day, o.hours, o.meet].some((b) => typeof b !== 'boolean') || !NOTICE_WAYS.some(([w]) => w === o.by)) return null;
  return { day: o.day, hours: o.hours, by: o.by, meet: o.meet };
}

/** Los de esta persona si los tiene elegidos; si no, los generales. */
export const noticesFor = (answers: any, s: GisellaSettings): CallNotices => parseNotices(answers?.reminders) ?? generalNotices(s);

export const REMINDER_WINDOW_H = { from: 0.75, to: 3 };
/** El del día anterior: con margen para esperar a que sea de día en su país. */
export const DAY_WINDOW_H = { from: 14, to: 28 };
export const REMINDER_MARK = { hours: 'call_reminder', day: 'call_reminder_day' } as const;

/** Cómo va un aviso: ya tramitado para esta llamada, sin tiempo para salir, o pendiente. */
export function noticeState(lead: { call_at: string; answers?: any }, kind: 'day' | 'hours', now = Date.now()): 'done' | 'late' | 'pending' {
  const at = Date.parse(lead.call_at);
  if (lead.answers?.[REMINDER_MARK[kind]] === new Date(at).toISOString()) return 'done';
  return at - now < (kind === 'day' ? DAY_WINDOW_H : REMINDER_WINDOW_H).from * 3600000 ? 'late' : 'pending';
}
