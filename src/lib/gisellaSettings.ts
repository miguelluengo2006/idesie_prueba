/**
 * Los ajustes de Gisella. Se guardan en la base de datos y se cambian en el CRM (Chats → Gisella).
 * Sin fila guardada valen los de aquí: no escribe a nadie y solo sale el recordatorio de la llamada.
 *
 * `current` son los ajustes en uso. En el servidor los carga loadGisella() al empezar cada petición; en el
 * navegador, el panel al traer los leads. Hay una sola cuenta, así que no se mezclan los de nadie.
 */
export interface GisellaSettings {
  /** Avisos y seguimientos los envía el equipo desde «Por enviar». En una conversación activa habla Gisella */
  manual: boolean;
  /** Contesta por WhatsApp a quien escribe */
  chat: boolean;
  /** always: siempre · offhours: solo cuando el equipo no está (L-V, 9 a 19 h de Madrid) */
  replyWhen: 'always' | 'offhours';
  /** Retoma una conversación abierta si la persona deja de contestar (gratis, dentro de las 24 h) */
  nudge: boolean;
  nudgeHours: number;
  /** Mensajes de pago (plantillas): los únicos que llegan fuera de las 24 h */
  paid: boolean;
  /** Escribe la primera a quien deja sus datos y no reserva (necesita `paid`) */
  first: boolean;
  firstAfterMin: number;
  /** Seguimientos a quien no contesta: 0 a 3 (al día siguiente, a los 3 días y a los 7) */
  followups: number;
  /** Descarta a quien no contesta tras el último seguimiento */
  discard: boolean;
  discardAfterDays: number;
  remindDayBefore: boolean;
  remindHoursBefore: boolean;
  remindBy: 'auto' | 'email' | 'both';
  /** Email a los alumnos a los que les faltan documentos */
  docs: boolean;
  docsEveryDays: number;
  docsMax: number;
  /** Horas en las que no escribe por iniciativa propia, en el país de cada persona */
  quietFrom: number;
  quietTo: number;
  weekends: boolean;
  givePrice: boolean;
  /** Indicaciones del equipo para sus conversaciones */
  notes: string;
  avoid: string;
  templateFirst: string;
  templateFollowup: string;
  templateReminder: string;
  templateReminderMeet: string;
  templateMissed: string;
  /** Cuenta de WhatsApp Business en Meta, para leer sus plantillas. Vacío: se averigua sola. */
  wabaId: string;
}

export const DEFAULT_SETTINGS: GisellaSettings = {
  manual: true, chat: false, replyWhen: 'always', nudge: true, nudgeHours: 4,
  paid: false, first: false, firstAfterMin: 20, followups: 0, discard: false, discardAfterDays: 7,
  remindDayBefore: false, remindHoursBefore: true, remindBy: 'auto',
  docs: false, docsEveryDays: 3, docsMax: 3,
  quietFrom: 21, quietTo: 9, weekends: true, givePrice: true, notes: '', avoid: '',
  templateFirst: '', templateFollowup: '', templateReminder: '', templateReminderMeet: '', templateMissed: '', wabaId: '',
};

export const FOLLOWUP_STEPS = [1, 3, 7];
export const NOTES_MAX = 1500;

const RANGE = { nudgeHours: [2, 20], firstAfterMin: [20, 1440], followups: [0, 3], discardAfterDays: [3, 30], docsEveryDays: [1, 14], docsMax: [1, 5], quietFrom: [18, 23], quietTo: [6, 12] } as const;
const CHOICE = { replyWhen: ['always', 'offhours'], remindBy: ['auto', 'email', 'both'] } as const;

/** Deja solo ajustes conocidos y con valores válidos; lo que falta o no cuadra se queda como en `base`. */
export function cleanSettings(input: unknown, base: GisellaSettings = DEFAULT_SETTINGS): GisellaSettings {
  const src = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const out = { ...base } as Record<string, unknown>;
  for (const [k, def] of Object.entries(DEFAULT_SETTINGS)) {
    const v = src[k];
    if (v === undefined) continue;
    if (k in CHOICE) {
      if ((CHOICE[k as keyof typeof CHOICE] as readonly unknown[]).includes(v)) out[k] = v;
    } else if (typeof def === 'boolean') {
      if (typeof v === 'boolean') out[k] = v;
    } else if (typeof def === 'number') {
      const [min, max] = RANGE[k as keyof typeof RANGE];
      if (typeof v === 'number' && Number.isFinite(v)) out[k] = Math.min(max, Math.max(min, Math.round(v)));
    } else if (typeof v === 'string') {
      // Los nombres de plantilla de Meta solo llevan minúsculas, números y guion bajo
      if (k.startsWith('template')) out[k] = /^[a-z0-9_]{0,120}$/.test(v.trim()) ? v.trim() : base[k as 'templateFirst'];
      else if (k === 'wabaId') out[k] = /^\d{0,30}$/.test(v.trim()) ? v.trim() : base.wabaId;
      else out[k] = v.replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, NOTES_MAX);
    }
  }
  return out as unknown as GisellaSettings;
}

/**
 * Con los envíos a mano, Gisella solo escribe dentro de una conversación activa (retomarla y recordar la llamada);
 * el resto queda apagado, diga lo que diga lo guardado.
 */
export const effective = (s: GisellaSettings): GisellaSettings =>
  s.manual ? { ...s, first: false, followups: 0, discard: false, remindDayBefore: s.chat, remindHoursBefore: s.chat, remindBy: 'auto', docs: false } : s;

let current: GisellaSettings = effective(DEFAULT_SETTINGS);
export const gisella = (): GisellaSettings => current;
export function applySettings(s: unknown): GisellaSettings {
  current = effective(cleanSettings(s));
  return current;
}

/** ¿Está el equipo para contestar? De lunes a viernes, de 9 a 19 h de Madrid. */
export function teamOnDuty(now = Date.now()): boolean {
  const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', weekday: 'short', hour: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(now));
  const day = p.find((x) => x.type === 'weekday')!.value;
  const hour = Number(p.find((x) => x.type === 'hour')!.value);
  return !['Sat', 'Sun'].includes(day) && hour >= 9 && hour < 19;
}
/** ¿Contesta Gisella ahora mismo a quien escriba? */
export const answersNow = (s: GisellaSettings = current, now = Date.now()): boolean => s.chat && (s.replyWhen === 'always' || !teamOnDuty(now));

/** ¿Puede escribir por iniciativa propia hoy, en la zona de esa persona? */
export function dayAllowed(tz: string, now = Date.now(), s: GisellaSettings = current): boolean {
  if (s.weekends) return true;
  return !['Sat', 'Sun'].includes(new Intl.DateTimeFormat('en-GB', { timeZone: tz, weekday: 'short' }).format(new Date(now)));
}
