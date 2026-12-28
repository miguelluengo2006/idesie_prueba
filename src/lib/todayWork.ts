import type { Lead } from '@/app/portal/leads/context';
import { conversationState } from '@/lib/conversation';

/** Qué toca hoy: quién espera respuesta y a quién hay que contactar. */
const CLOSED: Lead['status'][] = ['lost', 'enrolled', 'paid'];

/** Fin del día de hoy en Madrid, en milisegundos. */
function endOfTodayMadrid(now = new Date()): number {
  const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  // 23:59 de Madrid ≈ 22:59/21:59 UTC; con margen de una hora basta para la cola
  return new Date(`${ymd}T23:59:59Z`).getTime() - 3600000;
}

/** Conversaciones que Gisella ha pasado al equipo y esperan respuesta: lo primero del día, lo más antiguo arriba. */
export function handoffs(leads: Lead[], now = new Date()): Lead[] {
  return leads
    .filter((l) => conversationState(l, now.getTime()) === 'needs_team')
    .sort((a, b) => new Date(a.wa_last!.created_at).getTime() - new Date(b.wa_last!.created_at).getTime());
}

/** Lo que toca hacer hoy: leads abiertos cuya próxima acción ya ha llegado (los nuevos sin tocar, siempre). Lo que lleva Gisella no entra. */
export function dueToday(leads: Lead[], now = new Date()): Lead[] {
  const limit = endOfTodayMadrid(now);
  return leads
    .filter((l) => !CLOSED.includes(l.status))
    .filter((l) => !['tomas', 'awaiting_tomas', 'needs_team'].includes(conversationState(l, now.getTime())))
    .filter((l) => {
      const due = l.next_action_at ?? (l.status === 'new' ? l.created_at : null);
      return due !== null && new Date(due).getTime() <= limit;
    })
    .sort((a, b) => {
      // Primero los nuevos (cuanto más esperan, peor), después lo más atrasado
      if ((a.status === 'new') !== (b.status === 'new')) return a.status === 'new' ? -1 : 1;
      const da = new Date(a.next_action_at ?? a.created_at).getTime();
      const db = new Date(b.next_action_at ?? b.created_at).getTime();
      return da - db;
    });
}

export function waiting(l: Lead, now = Date.now()): { text: string; urgent: boolean } {
  if (l.status === 'new') {
    const h = Math.floor((now - new Date(l.created_at).getTime()) / 3600000);
    const text = h < 1 ? 'Entró hace menos de 1 h' : h < 48 ? `Sin atender · ${h} h` : `Sin atender · ${Math.floor(h / 24)} días`;
    return { text, urgent: h >= 2 };
  }
  const due = new Date(l.next_action_at!).getTime();
  const days = Math.floor((now - due) / 86400000);
  if (days >= 1) return { text: `Atrasado ${days} ${days === 1 ? 'día' : 'días'}`, urgent: true };
  return { text: due > now ? 'Para hoy' : 'Toca ya', urgent: false };
}

export function waitedFor(iso: string, now = Date.now()): string {
  const m = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60000));
  if (m < 60) return `hace ${m} min`;
  const h = Math.floor(m / 60);
  return h < 48 ? `hace ${h} h` : `hace ${Math.floor(h / 24)} días`;
}

export function lastNote(notes: string | null): string {
  const line = (notes || '').trim().split('\n').filter(Boolean).pop() || '';
  return line.length > 110 ? `${line.slice(0, 110)}…` : line;
}
