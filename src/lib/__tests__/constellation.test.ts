import { describe, expect, it } from 'vitest';
import { buildGraph, isUrgent } from '@/components/portal/constellation/buildGraph';

const NOW = new Date('2026-12-02T12:00:00Z').getTime();
const lead = (over: any) => ({
  id: over.id, name: over.id, email: over.email ?? `${over.id}@x.com`, phone: over.phone ?? null, company: null, message: '',
  status: over.status ?? 'new', kind: 'proposal', call_at: null, source: 'landing', answers: over.answers ?? null, cohort_id: null,
  notes: null, created_at: over.created_at ?? new Date(NOW - 3600000).toISOString(), next_action_at: over.next_action_at ?? null,
});

describe('Constelación', () => {
  it('agrupa por país con un ancla por grupo y une a la misma persona', () => {
    const g = buildGraph(
      [lead({ id: 'a', phone: '+591 77123456', email: 'r@x.com' }), lead({ id: 'b', phone: '+591 77123456', email: 'otro@x.com' }), lead({ id: 'c', phone: '+34 600112233' })] as any,
      { groupBy: 'country', range: 0, now: NOW }
    );
    const hubs = g.nodes.filter((n) => n.kind === 'hub').map((n: any) => `${n.label}:${n.count}`);
    expect(hubs.sort()).toEqual(['🇧🇴 Bolivia:2', '🇪🇸 España:1']);
    expect(g.links.filter((l) => l.kind === 'person')).toEqual([{ source: 'a', target: 'b', kind: 'person' }]);
  });

  it('agrupa por campaña conocida y filtra por periodo', () => {
    const g = buildGraph(
      [
        lead({ id: 'a', answers: { utm: { utm_campaign: '120252266569250511' } } }),
        lead({ id: 'old', created_at: new Date(NOW - 40 * 86400000).toISOString() }),
      ] as any,
      { groupBy: 'origin', range: 30, now: NOW }
    );
    expect(g.nodes.filter((n) => n.kind === 'lead')).toHaveLength(1);
    expect(g.nodes.find((n) => n.kind === 'hub')).toMatchObject({ label: 'Meta · dic (leads)' });
  });

  it('marca con retraso a los nuevos de más de 24 h y los seguimientos atrasados', () => {
    expect(isUrgent(lead({ id: 'a', created_at: new Date(NOW - 30 * 3600000).toISOString() }) as any, NOW)).toBe(true);
    expect(isUrgent(lead({ id: 'b' }) as any, NOW)).toBe(false);
    expect(isUrgent(lead({ id: 'c', status: 'contacted', next_action_at: new Date(NOW - 2 * 86400000).toISOString() }) as any, NOW)).toBe(true);
    expect(isUrgent(lead({ id: 'd', status: 'enrolled', created_at: new Date(NOW - 9e9).toISOString() }) as any, NOW)).toBe(false);
  });
});
