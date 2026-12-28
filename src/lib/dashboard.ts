/**
 * Cálculos del Resumen del CRM: cómo va el objetivo, el embudo de la campaña, el trabajo de Gisella y de dónde
 * llegan los leads. Sin red ni React, para poder probarlo.
 */
import { ENROLL_GOAL, GOAL_END, GOAL_START } from '@/lib/dailyReport';
import { reachedStatus, type LeadStatus } from '@/lib/admissions';
import { conversationState, type ConversationLead } from '@/lib/conversation';

const DAY = 86400000;

export interface GoalProgress {
  goal: number;
  enrolled: number;
  daysLeft: number;
  /** Matrículas que tocarían a estas alturas si fuesen repartidas por igual en el periodo. */
  expected: number;
  /** Cuántas hacen falta por semana a partir de hoy para llegar. */
  perWeek: number;
  pace: 'done' | 'ahead' | 'on_track' | 'behind';
  /** Parte del periodo que ya ha pasado (0-1), para la marca de la barra. */
  elapsed: number;
}

export function goalProgress(enrolled: number, now = Date.now()): GoalProgress {
  const start = Date.parse(GOAL_START);
  const end = Date.parse(GOAL_END);
  const elapsed = Math.min(1, Math.max(0, (now - start) / (end - start)));
  const daysLeft = Math.max(0, Math.ceil((end - now) / DAY));
  const expected = Math.round(ENROLL_GOAL * elapsed);
  const remaining = Math.max(0, ENROLL_GOAL - enrolled);
  const perWeek = daysLeft > 0 ? Math.round((remaining / (daysLeft / 7)) * 10) / 10 : remaining;
  const pace = enrolled >= ENROLL_GOAL ? 'done' : enrolled > expected ? 'ahead' : enrolled === expected ? 'on_track' : 'behind';
  return { goal: ENROLL_GOAL, enrolled, daysLeft, expected, perWeek, pace, elapsed };
}

interface FunnelLead {
  status: LeadStatus | string;
  created_at: string;
}

/** Del lead a la matrícula, contando solo lo que ha entrado desde que empezó la campaña. */
export function campaignFunnel(leads: FunnelLead[]): { leads: number; call: number; enrolled: number } {
  const start = Date.parse(GOAL_START);
  const rows = leads.filter((l) => Date.parse(l.created_at) >= start);
  return {
    leads: rows.length,
    call: rows.filter((l) => reachedStatus(l.status as LeadStatus, 'call')).length,
    enrolled: rows.filter((l) => l.status === 'enrolled' || l.status === 'paid').length,
  };
}

/** Matrículas que cuentan para el objetivo (las mismas que el informe de Telegram). */
export function enrolledCount(leads: { status: string }[]): number {
  return leads.filter((l) => l.status === 'enrolled' || l.status === 'paid').length;
}

export interface TomasStats {
  talking: number;
  awaiting: number;
  handedOff: number;
  /** A cuántos ha escrito alguien por WhatsApp y cuántos han contestado. */
  written: number;
  replied: number;
}

export function tomasStats(leads: (ConversationLead & { wa_last_inbound_at?: string | null })[], now = Date.now()): TomasStats {
  const out: TomasStats = { talking: 0, awaiting: 0, handedOff: 0, written: 0, replied: 0 };
  for (const l of leads) {
    const s = conversationState(l, now);
    if (s === 'tomas') out.talking += 1;
    if (s === 'awaiting_tomas') out.awaiting += 1;
    if (s === 'needs_team') out.handedOff += 1;
    if ((l.wa_count || 0) > 0) {
      out.written += 1;
      if (l.wa_last_inbound_at) out.replied += 1;
    }
  }
  return out;
}

/** Cuántos leads llegan por cada origen en los últimos `days` días: los 4 primeros y el resto en «Otros». */
export function originBreakdown<T extends { created_at: string }>(
  leads: T[],
  originOf: (l: T) => string,
  days = 14,
  now = Date.now(),
): { label: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const l of leads) {
    if (now - Date.parse(l.created_at) > days * DAY) continue;
    const k = originOf(l);
    counts.set(k, (counts.get(k) || 0) + 1);
  }
  const sorted = [...counts.entries()].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count);
  if (sorted.length <= 5) return sorted;
  const rest = sorted.slice(4).reduce((a, r) => a + r.count, 0);
  return [...sorted.slice(0, 4), { label: 'Otros', count: rest }];
}
