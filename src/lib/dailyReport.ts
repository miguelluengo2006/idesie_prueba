/**
 * Informe diario por Telegram: cómo va el embudo (leads → llamada → matrícula) y qué hay que hacer hoy.
 * La parte de cálculo es pura (sin red ni base de datos) para poder probarla.
 */
import type { LeadStatus } from '@/lib/admissions';
import { daysUntilDiscard, phoneCountry } from '@/lib/leadActions';

/** Objetivo de la campaña del Máster BIM: 15 matrículas entre el 2 de diciembre de 2026 y el 2 de febrero de 2027. */
export const ENROLL_GOAL = 15;
export const GOAL_START = '2026-12-02T00:00:00Z';
export const GOAL_END = '2027-02-02T23:59:59Z';

export interface ReportLead {
  id: string;
  name: string;
  phone: string | null;
  status: LeadStatus;
  source: string;
  created_at: string;
  updated_at?: string | null;
  last_contact_at?: string | null;
  contact_attempts?: number | null;
  next_action_at?: string | null;
  call_at?: string | null;
}

export interface MetaDay {
  spend: number;
  leads: number;
  byCountry: { country: string; spend: number; leads: number }[];
}

const esc = (v: unknown) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const eur = (n: number) => `${n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

export function buildDailyReport(leads: ReportLead[], opts: { now?: Date; meta?: MetaDay | null; enrolledSinceStart?: number } = {}): string {
  const now = opts.now ?? new Date();
  const t = now.getTime();
  const day = 86400000;
  const open = (l: ReportLead) => ['new', 'contacted', 'admission', 'call', 'followup'].includes(l.status);

  const last24 = leads.filter((l) => t - new Date(l.created_at).getTime() <= day);
  const byCountry = new Map<string, number>();
  for (const l of last24) {
    const c = phoneCountry(l.phone);
    const k = c ? `${c.flag} ${c.name}` : 'Sin país';
    byCountry.set(k, (byCountry.get(k) || 0) + 1);
  }

  const unattended = leads.filter((l) => l.status === 'new' && t - new Date(l.created_at).getTime() > day);
  const due = leads.filter((l) => open(l) && (l.next_action_at ? new Date(l.next_action_at).getTime() <= t + day / 2 : l.status === 'new'));
  const discardSoon = leads.filter((l) => {
    const d = daysUntilDiscard(l, t);
    return d !== null && d <= 2;
  });
  const count = (s: LeadStatus) => leads.filter((l) => l.status === s).length;
  const enrolled = opts.enrolledSinceStart ?? count('enrolled') + count('paid');

  const start = new Date(GOAL_START).getTime();
  const end = new Date(GOAL_END).getTime();
  const daysLeft = Math.max(0, Math.ceil((end - t) / day));
  const elapsed = Math.min(1, Math.max(0, (t - start) / (end - start)));
  const expected = Math.round(ENROLL_GOAL * elapsed);

  const date = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', weekday: 'long', day: 'numeric', month: 'long' }).format(now);
  const lines: string[] = [`📊 <b>Máster BIM · informe del ${esc(date)}</b>`, ''];

  lines.push(`🎯 <b>Matrículas: ${enrolled} de ${ENROLL_GOAL}</b> · quedan ${daysLeft} días${enrolled < expected ? ` · <i>a estas alturas tocarían ${expected}</i>` : ''}`);
  lines.push('');

  lines.push(`🆕 <b>Leads últimas 24 h: ${last24.length}</b>`);
  if (byCountry.size) lines.push([...byCountry.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${esc(k)} ${v}`).join(' · '));

  if (opts.meta) {
    const m = opts.meta;
    const cpl = m.leads ? eur(m.spend / m.leads) : '—';
    lines.push('');
    lines.push(`📣 <b>Meta ayer:</b> ${eur(m.spend)} · ${m.leads} leads · ${cpl} por lead`);
    const rows = m.byCountry.filter((r) => r.spend > 0).sort((a, b) => b.spend - a.spend).slice(0, 5);
    if (rows.length) lines.push(rows.map((r) => `${esc(r.country)} ${eur(r.spend)} → ${r.leads}`).join(' · '));
  }

  lines.push('');
  lines.push(`🧭 <b>Embudo</b>: nuevos ${count('new')} · contactados ${count('contacted')} · llamada ${count('call')} · admisión ${count('admission')} · lo están pensando ${count('followup')} · matriculados ${count('enrolled') + count('paid')}`);

  lines.push('');
  lines.push(`✅ <b>Hoy toca: ${due.length}</b>`);
  if (unattended.length) lines.push(`🔴 ${unattended.length} sin atender desde hace más de 24 h: ${unattended.slice(0, 5).map((l) => esc(l.name.split(' ')[0])).join(', ')}${unattended.length > 5 ? '…' : ''}`);
  if (discardSoon.length) lines.push(`⏳ ${discardSoon.length} se descartan en 2 días o menos si nadie los toca: ${discardSoon.slice(0, 5).map((l) => esc(l.name.split(' ')[0])).join(', ')}${discardSoon.length > 5 ? '…' : ''}`);
  if (!unattended.length && !discardSoon.length) lines.push('Todo al día 👌');

  return lines.join('\n');
}
