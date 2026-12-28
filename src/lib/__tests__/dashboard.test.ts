import { TOMAS_CHATS, TOMAS_STARTS } from '@/lib/conversation';
import { describe, expect, it } from 'vitest';
import { campaignFunnel, goalProgress, originBreakdown, tomasStats } from '@/lib/dashboard';

describe('goalProgress', () => {
  it('a mitad de periodo sin matrículas va por detrás', () => {
    const g = goalProgress(0, Date.parse('2026-12-19T12:00:00Z'));
    expect(g.goal).toBe(15);
    expect(g.daysLeft).toBe(46);
    expect(g.expected).toBe(4);
    expect(g.pace).toBe('behind');
    expect(g.perWeek).toBeCloseTo(2.3, 1);
  });
  it('al principio, con una ya va por delante', () => {
    expect(goalProgress(1, Date.parse('2026-12-03T00:00:00Z')).pace).toBe('ahead');
  });
  it('conseguido', () => {
    const g = goalProgress(15, Date.parse('2027-01-20T00:00:00Z'));
    expect(g.pace).toBe('done');
    expect(g.perWeek).toBe(0);
  });
  it('acabado el plazo no da días negativos', () => {
    expect(goalProgress(3, Date.parse('2027-03-01T00:00:00Z')).daysLeft).toBe(0);
  });
});

describe('campaignFunnel', () => {
  it('cuenta desde el 2 de diciembre y la llamada incluye a los que pasaron de ella', () => {
    const f = campaignFunnel([
      { status: 'new', created_at: '2026-12-10T00:00:00Z' },
      { status: 'call', created_at: '2026-12-10T00:00:00Z' },
      { status: 'admission', created_at: '2026-12-10T00:00:00Z' },
      { status: 'paid', created_at: '2026-12-10T00:00:00Z' },
      { status: 'lost', created_at: '2026-12-10T00:00:00Z' },
      { status: 'enrolled', created_at: '2026-11-10T00:00:00Z' },
    ]);
    expect(f).toEqual({ leads: 5, call: 3, enrolled: 1 });
  });
});

describe('tomasStats', () => {
  const now = Date.parse('2026-12-19T12:00:00Z');
  it('separa conversaciones, esperas, traspasos y respuestas', () => {
    const s = tomasStats(
      [
        { status: 'new', created_at: '2026-12-19T10:00:00Z', setter_mode: 'ai' },
        { status: 'contacted', created_at: '2026-12-18T10:00:00Z', setter_mode: 'ai', wa_count: 4, wa_last_inbound_at: '2026-12-19T09:00:00Z', wa_last: { direction: 'out', author: 'ai', body: 'x', created_at: '2026-12-19T09:01:00Z' } as any },
        { status: 'admission', created_at: '2026-12-18T10:00:00Z', setter_mode: 'human', wa_count: 2, wa_last_inbound_at: '2026-12-19T09:00:00Z', wa_last: { direction: 'in', author: 'lead', body: 'x', created_at: '2026-12-19T09:00:00Z' } as any },
        { status: 'contacted', created_at: '2026-12-18T10:00:00Z', setter_mode: 'ai', wa_count: 1, wa_last: { direction: 'out', author: 'system', body: 'x', created_at: '2026-12-18T10:01:00Z' } as any },
      ],
      now,
    );
    expect(s).toEqual({ talking: TOMAS_CHATS ? 2 : 0, awaiting: TOMAS_CHATS && TOMAS_STARTS ? 1 : 0, handedOff: 1, written: 3, replied: 2 });
  });
});

describe('originBreakdown', () => {
  it('agrupa, ordena y junta el resto en «Otros»', () => {
    const now = Date.parse('2026-12-19T12:00:00Z');
    const mk = (o: string, n: number, at = '2026-12-18T00:00:00Z') => Array.from({ length: n }, () => ({ o, created_at: at }));
    const rows = [...mk('Meta', 5), ...mk('Google', 3), ...mk('A', 2), ...mk('B', 1), ...mk('C', 1), ...mk('D', 1), ...mk('Meta', 9, '2026-11-01T00:00:00Z')];
    expect(originBreakdown(rows, (r) => r.o, 14, now)).toEqual([
      { label: 'Meta', count: 5 },
      { label: 'Google', count: 3 },
      { label: 'A', count: 2 },
      { label: 'B', count: 1 },
      { label: 'Otros', count: 2 },
    ]);
  });
});
