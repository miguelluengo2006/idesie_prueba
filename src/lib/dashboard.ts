/** Cálculos de la portada del CRM: cómo va el objetivo y el embudo de la campaña. Sin red ni React, para poder probarlo. */
import { ENROLL_GOAL, GOAL_END, GOAL_START } from '@/lib/dailyReport';
import { reachedStatus, type LeadStatus } from '@/lib/admissions';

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
