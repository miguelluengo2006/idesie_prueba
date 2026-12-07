/**
 * Convierte los leads en la «Constelación»: un punto por lead, un ancla por grupo (país, programa, origen o
 * convocatoria) y líneas entre las solicitudes de la misma persona. Lógica pura para poder probarla.
 */
import type { Lead } from '@/app/portal/leads/context';
import type { Cohort } from '@/lib/admissions';
import { phoneCountry } from '@/lib/leadActions';
import { originLabel } from '@/lib/attribution';
import { contactKeys, leadInterest } from '@/components/portal/leadMeta';

export type GroupBy = 'country' | 'program' | 'origin' | 'cohort';
export type Range = 7 | 30 | 90 | 0;

/** Cuatro fases para el color (las siete etapas no se distinguen bien por tono); la etapa exacta va en el tooltip. */
export type Phase = 'new' | 'talking' | 'admission' | 'won' | 'lost';
export const PHASE_OF: Record<Lead['status'], Phase> = {
  new: 'new',
  contacted: 'talking',
  followup: 'talking',
  admission: 'admission',
  call: 'admission',
  enrolled: 'won',
  paid: 'won',
  lost: 'lost',
};

/** Rampa secuencial sobre el cielo oscuro: cuanto más avanzado, más brilla (de recién llegado a matriculado).
 *  Descartado: hueco y gris. */
export const PHASES: { id: Phase; label: string; color: string }[] = [
  { id: 'new', label: 'Nuevo', color: '#4f7fca' },
  { id: 'talking', label: 'En contacto', color: '#6aa8ff' },
  { id: 'admission', label: 'Admisión / llamada', color: '#a9cdff' },
  { id: 'won', label: 'Matriculado', color: '#f2f7ff' },
  { id: 'lost', label: 'Descartado', color: '#6b7790' },
];
export const URGENT_RING = '#ff7a7a';

/** Campañas conocidas de Meta por su id (utm_campaign); el resto se muestra por sus últimas cifras. */
const CAMPAIGNS: Record<string, string> = {
  '120252266569250511': 'Meta · dic (leads)',
  '120252163679040511': 'Meta · nov (visitas)',
};

export interface LeadNode {
  id: string;
  kind: 'lead';
  lead: Lead;
  group: string;
  phase: Phase;
  urgent: boolean;
  x?: number;
  y?: number;
}
export interface HubNode {
  id: string;
  kind: 'hub';
  label: string;
  count: number;
  x?: number;
  y?: number;
}
export type GraphNode = LeadNode | HubNode;
export interface GraphLink {
  source: string;
  target: string;
  kind: 'group' | 'person';
}

function groupOf(l: Lead, by: GroupBy, cohorts: Map<string, string>): string {
  switch (by) {
    case 'country': {
      const c = phoneCountry(l.phone);
      return c ? `${c.flag} ${c.name}` : 'País desconocido';
    }
    case 'program': {
      const i = (leadInterest(l) || '').toLowerCase();
      if (i.includes('presencial') || i.includes('full time')) return 'Máster BIM presencial';
      if (i.includes('online')) return 'Máster BIM online';
      if (i.includes('bim')) return 'Máster BIM (sin modalidad)';
      return 'Otros / sin programa';
    }
    case 'origin': {
      const campaign = l.answers?.utm?.utm_campaign;
      if (campaign) return CAMPAIGNS[campaign] || `Meta · campaña …${campaign.slice(-4)}`;
      if (l.answers?.origin || l.answers?.utm) return originLabel({ referrer: l.answers?.origin?.referrer, utm: l.answers?.utm });
      if (l.source === 'facebook') return 'Formulario de Facebook';
      if (l.source === 'manual') return 'Añadido a mano';
      if (l.source === 'landing') return 'Landing (sin anuncio)';
      return l.kind === 'call' ? 'Web · pide llamada' : 'Web · formulario';
    }
    case 'cohort':
      return (l.cohort_id && cohorts.get(l.cohort_id)) || 'Sin convocatoria';
  }
}

/** Sin atender más de 24 h, o con el seguimiento atrasado más de un día. */
export function isUrgent(l: Lead, now = Date.now()): boolean {
  if (['lost', 'enrolled', 'paid'].includes(l.status)) return false;
  if (l.status === 'new') return now - new Date(l.created_at).getTime() > 86400000;
  return !!l.next_action_at && now - new Date(l.next_action_at).getTime() > 86400000;
}

export function buildGraph(
  leads: Lead[],
  opts: { groupBy: GroupBy; range: Range; cohorts?: Cohort[]; now?: number }
): { nodes: GraphNode[]; links: GraphLink[] } {
  const now = opts.now ?? Date.now();
  const cohortNames = new Map((opts.cohorts || []).map((c) => [c.id, c.name]));
  const inRange = opts.range ? leads.filter((l) => now - new Date(l.created_at).getTime() <= opts.range * 86400000) : leads;

  const hubs = new Map<string, HubNode>();
  const nodes: GraphNode[] = [];
  const links: GraphLink[] = [];

  for (const l of inRange) {
    const group = groupOf(l, opts.groupBy, cohortNames);
    const hubId = `hub:${group}`;
    const hub = hubs.get(hubId) || { id: hubId, kind: 'hub' as const, label: group, count: 0 };
    hub.count += 1;
    hubs.set(hubId, hub);
    nodes.push({ id: l.id, kind: 'lead', lead: l, group, phase: PHASE_OF[l.status], urgent: isUrgent(l, now) });
    links.push({ source: l.id, target: hubId, kind: 'group' });
  }

  // La misma persona (email o teléfono) con varias solicitudes: se unen entre sí
  const byKey = new Map<string, string>();
  const seen = new Set<string>();
  for (const l of inRange) {
    for (const k of contactKeys(l)) {
      const other = byKey.get(k);
      if (other && other !== l.id) {
        const pair = [other, l.id].sort().join('|');
        if (!seen.has(pair)) {
          seen.add(pair);
          links.push({ source: other, target: l.id, kind: 'person' });
        }
      } else if (!other) {
        byKey.set(k, l.id);
      }
    }
  }

  // Las anclas al final: se dibujan encima de los puntos
  return { nodes: [...nodes, ...hubs.values()], links };
}
