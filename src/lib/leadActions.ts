/**
 * Acciones rápidas del CRM: cada botón («WhatsApp enviado», «No contesta», «Interesado»…) decide solo
 * la etapa, la nota y cuándo toca volver a contactar, para que nadie tenga que hacerlo a mano.
 * Es lógica pura (sin base de datos) para poder probarla.
 */
import { onWaitlist } from '@/lib/onlineStatus';
import type { LeadStatus } from '@/lib/admissions';

export const LEAD_ACTIONS = ['whatsapp', 'call', 'email', 'no_answer', 'interested', 'booked', 'not_fit', 'snooze', 'enrolled'] as const;
export type LeadAction = (typeof LEAD_ACTIONS)[number];

export function isLeadAction(v: unknown): v is LeadAction {
  return typeof v === 'string' && (LEAD_ACTIONS as readonly string[]).includes(v);
}

export interface LeadActionInput {
  action: LeadAction;
  /** Motivo del WhatsApp («Agendar una llamada»…), del descarte, etc. */
  detail?: string;
  /** Para «snooze»: dentro de cuántos días */
  days?: number;
}

export interface LeadActionState {
  status: LeadStatus;
  notes: string | null;
  contact_attempts: number;
}

export interface LeadActionResult {
  status: LeadStatus;
  notes: string;
  next_action_at: string | null;
  last_contact_at?: string;
  contact_attempts: number;
}

const TZ = 'Europe/Madrid';
/** Tras tantos intentos sin respuesta pasa a «Seguimiento» y se espacia el contacto. */
export const MAX_ATTEMPTS = 4;

/** Mañana (o dentro de `days` días) a las 10:00 de Madrid, para que la cola salga a primera hora. */
export function atTenMadrid(now: Date, days: number): Date {
  const d = new Date(now.getTime() + days * 86400000);
  const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  // Diferencia de Madrid con UTC ese día (1 h en invierno, 2 h en verano)
  const probe = new Date(`${ymd}T10:00:00Z`);
  const madridHour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', hourCycle: 'h23' }).format(probe));
  const offsetH = madridHour - 10;
  return new Date(probe.getTime() - offsetH * 3600000);
}

function stamp(now: Date): string {
  return new Intl.DateTimeFormat('es-ES', { timeZone: TZ, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(now);
}

const LABEL: Record<LeadAction, string> = {
  whatsapp: 'WhatsApp enviado',
  call: 'Llamada hecha',
  email: 'Email enviado',
  no_answer: 'No contesta',
  interested: 'Interesado: pasa a admisión',
  booked: 'Llamada agendada',
  not_fit: 'Descartado',
  snooze: 'Pospuesto',
  enrolled: 'Matriculado',
};

/** Estados en los que un primer contacto no debe hacer retroceder la etapa. */
const ADVANCED: LeadStatus[] = ['admission', 'call', 'followup', 'enrolled', 'paid'];

export function applyLeadAction(lead: LeadActionState, input: LeadActionInput, now = new Date()): LeadActionResult {
  const attempts = lead.contact_attempts || 0;
  const detail = input.detail?.trim().slice(0, 300);
  let status = lead.status;
  let next: Date | null = null;
  let contacted = false;
  let newAttempts = attempts;
  let label = LABEL[input.action];

  switch (input.action) {
    case 'whatsapp':
    case 'email':
    case 'call':
      contacted = true;
      newAttempts = attempts + 1;
      if (status === 'new' || status === 'lost') status = 'contacted';
      // Si no responde, vuelve a la cola en 2 días
      next = atTenMadrid(now, 2);
      break;
    case 'no_answer':
      contacted = true;
      newAttempts = attempts + 1;
      if (status === 'new') status = 'contacted';
      if (newAttempts >= MAX_ATTEMPTS) {
        if (!ADVANCED.includes(status) || status === 'admission') status = 'followup';
        next = atTenMadrid(now, 7);
        label = `${label} (${newAttempts} intentos): pasa a seguimiento semanal`;
      } else {
        next = atTenMadrid(now, 1);
        label = `${label} (intento ${newAttempts})`;
      }
      break;
    case 'interested':
      contacted = true;
      if (!['call', 'enrolled', 'paid'].includes(status)) status = 'admission';
      next = atTenMadrid(now, 2);
      break;
    case 'booked':
      contacted = true;
      if (!['enrolled', 'paid'].includes(status)) status = 'call';
      next = atTenMadrid(now, 1);
      break;
    case 'not_fit':
      status = 'lost';
      next = null;
      break;
    case 'snooze': {
      const days = Math.min(Math.max(Math.round(input.days || 1), 1), 60);
      next = atTenMadrid(now, days);
      label = `${label} ${days} ${days === 1 ? 'día' : 'días'}`;
      break;
    }
    case 'enrolled':
      status = 'enrolled';
      next = null;
      break;
  }

  const line = `[${stamp(now)}] ${label}${detail ? `: ${detail}` : ''}`;
  return {
    status,
    notes: lead.notes ? `${lead.notes}\n${line}` : line,
    next_action_at: next ? next.toISOString() : null,
    ...(contacted ? { last_contact_at: now.toISOString() } : {}),
    contact_attempts: newAttempts,
  };
}

/** País por el prefijo del teléfono (los que llegan por las campañas), para ver de un vistazo de dónde es. */
const PREFIXES: [string, string, string][] = [
  ['34', '🇪🇸', 'España'], ['52', '🇲🇽', 'México'], ['54', '🇦🇷', 'Argentina'], ['57', '🇨🇴', 'Colombia'], ['51', '🇵🇪', 'Perú'],
  ['56', '🇨🇱', 'Chile'], ['58', '🇻🇪', 'Venezuela'], ['591', '🇧🇴', 'Bolivia'], ['593', '🇪🇨', 'Ecuador'], ['595', '🇵🇾', 'Paraguay'],
  ['598', '🇺🇾', 'Uruguay'], ['502', '🇬🇹', 'Guatemala'], ['503', '🇸🇻', 'El Salvador'], ['504', '🇭🇳', 'Honduras'], ['505', '🇳🇮', 'Nicaragua'],
  ['506', '🇨🇷', 'Costa Rica'], ['507', '🇵🇦', 'Panamá'], ['1809', '🇩🇴', 'Rep. Dominicana'], ['1829', '🇩🇴', 'Rep. Dominicana'],
  ['1849', '🇩🇴', 'Rep. Dominicana'], ['1', '🇺🇸', 'EE. UU.'],
];
export function phoneCountry(phone: string | null | undefined): { flag: string; name: string } | null {
  if (!phone) return null;
  const raw = phone.trim();
  let digits = raw.replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  else if (!raw.startsWith('+')) return digits.length === 9 && /^[6789]/.test(digits) ? { flag: '🇪🇸', name: 'España' } : null;
  const hit = PREFIXES.filter(([p]) => digits.startsWith(p)).sort((a, b) => b[0].length - a[0].length)[0];
  return hit ? { flag: hit[1], name: hit[2] } : null;
}
export function phoneFlag(phone: string | null | undefined): string {
  return phoneCountry(phone)?.flag || '';
}

/** Clave de contacto para detectar la misma persona: email en minúsculas o los últimos 9 dígitos del teléfono. */
export function phoneKey(phone: string | null | undefined): string | null {
  const d = (phone || '').replace(/\D/g, '');
  return d.length >= 8 ? d.slice(-9) : null;
}

/* ── Descarte automático ──────────────────────────────────────────────────── */

/** Días sin ninguna actualización tras los que un lead abierto se descarta solo. */
export const AUTO_DISCARD_DAYS = 7;
/**
 * La regla empezó a contar el 2 de diciembre de 2026: lo que ya estaba parado antes tuvo una semana de margen
 * en vez de descartarse de golpe el primer día.
 */
export const AUTO_DISCARD_SINCE = '2026-12-02T16:00:00Z';

const OPEN: LeadStatus[] = ['new', 'contacted', 'admission', 'call', 'followup'];

export interface DiscardCheck {
  status: LeadStatus;
  created_at: string;
  updated_at?: string | null;
  last_contact_at?: string | null;
  next_action_at?: string | null;
  call_at?: string | null;
  /** Intentos de contacto apuntados (WhatsApp, llamada, «No contesta»…) */
  contact_attempts?: number | null;
  answers?: any;
}

/** Última vez que pasó algo con el lead (alta, cambio, nota o contacto), con el arranque de la regla como suelo. */
export function lastActivity(l: DiscardCheck): number {
  return Math.max(
    new Date(l.created_at).getTime(),
    l.updated_at ? new Date(l.updated_at).getTime() : 0,
    l.last_contact_at ? new Date(l.last_contact_at).getTime() : 0,
    new Date(AUTO_DISCARD_SINCE).getTime()
  );
}

/** Días que le quedan antes de descartarse solo (null si no aplica: cerrado, pospuesto o con llamada por delante). */
export function daysUntilDiscard(l: DiscardCheck, now = Date.now()): number | null {
  if (!OPEN.includes(l.status)) return null;
  // En la lista de espera del online: espera a que abramos nosotros
  if (onWaitlist(l)) return null;
  // Pospuesto a propósito o con una llamada futura: no está abandonado
  if (l.next_action_at && new Date(l.next_action_at).getTime() > now) return null;
  if (l.call_at && new Date(l.call_at).getTime() > now) return null;
  // Nadie lo ha intentado contactar: no se descarta (sería perder un lead pagado sin una sola llamada).
  // Se queda en «Hoy toca» en rojo hasta que alguien lo atienda.
  if (!(l.contact_attempts && l.contact_attempts > 0) && !l.last_contact_at) return null;
  const left = AUTO_DISCARD_DAYS - (now - lastActivity(l)) / 86400000;
  return Math.max(0, Math.ceil(left));
}

export function shouldAutoDiscard(l: DiscardCheck, now = Date.now()): boolean {
  return daysUntilDiscard(l, now) === 0;
}

export function autoDiscardNote(notes: string | null, now = new Date()): string {
  const line = `[${stamp(now)}] Descartado automáticamente: ${AUTO_DISCARD_DAYS} días sin ninguna actualización. Para recuperarlo, cámbialo de etapa.`;
  return notes ? `${notes}\n${line}` : line;
}
