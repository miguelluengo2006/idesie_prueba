import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ db: { leads: [] as any[], wa_messages: [] as any[] } as Record<string, any[]>, turn: vi.fn(), sent: [] as string[], tg: [] as string[] }));
vi.mock('@/lib/setter/brain', async (o) => ({ ...(await o<object>()), setterTurn: (...a: unknown[]) => h.turn(...a) }));
vi.mock('@/lib/telegram', async (o) => ({ ...(await o<object>()), sendTelegram: async (t: string) => { h.tg.push(t); return true; } }));

import { applySettings } from '@/lib/gisellaSettings';
import { runUnanswered } from '@/lib/setter/engine';

const now = Date.parse('2026-12-29T15:00:00Z');
const t = (m: number) => new Date(now + m * 60000).toISOString();
const db = {
  from: (table: string) => {
    const f: ((r: any) => boolean)[] = []; let patch: any = null; let desc = false;
    const run = () => { const hit = h.db[table].filter((r) => f.every((x) => x(r))); if (patch) hit.forEach((r) => Object.assign(r, patch)); return desc ? [...hit].sort((a, b) => b.created_at.localeCompare(a.created_at)) : hit; };
    const q: any = {
      select: () => q, limit: () => q, order: () => { desc = true; return q; }, update: (p: any) => { patch = p; return q; },
      insert: async (r: any) => { h.db[table].push({ id: `n${h.db[table].length}`, created_at: t(0), ...r }); return { error: null }; },
      eq: (c: string, v: any) => { f.push((r) => r[c] === v); return q; }, gte: (c: string, v: any) => { f.push((r) => r[c] >= v); return q; },
      maybeSingle: async () => ({ data: run()[0] ?? null }), then: (ok: any, ko: any) => Promise.resolve({ data: run().map((r) => ({ ...r })) }).then(ok, ko),
    };
    return q;
  },
} as any;
const setup = (min: number, o: object = {}, m: object = {}) => {
  h.db.leads = [{ id: 'l', owner_id: 'o', name: 'Ana', phone: '+34600000000', answers: {}, setter_mode: 'ai', status: 'contacted', wa_last_inbound_at: t(-min), ...o }];
  h.db.wa_messages = [{ id: 'm', lead_id: 'l', direction: 'in', author: 'lead', status: 'received', wa_message_id: 'w', body: '¿Precio?', created_at: t(-min), ...m }];
};
const run = () => runUnanswered(db, 'o', 'https://x.es', now);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(now);
  for (const k of ['WHATSAPP_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID', 'ANTHROPIC_API_KEY']) vi.stubEnv(k, 'x');
  vi.stubGlobal('fetch', vi.fn(async (_u: any, o: any) => { h.sent.push(JSON.parse(o.body).text.body); return new Response(JSON.stringify({ messages: [{ id: 'out' }] })); }));
  applySettings({ chat: true });
  h.turn.mockReset().mockResolvedValue({ reply: 'Hola Ana', handoff: false });
});
afterEach(() => { h.sent.length = 0; h.tg.length = 0; vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); applySettings(null); });

describe('mensajes sin contestar', () => {
  it('los contesta una sola vez', async () => {
    setup(300);
    expect([await run(), await run()]).toEqual([1, 0]);
    expect(h.sent).toEqual(['Hola Ana']);
  });
  it('respeta los recién llegados, los del equipo, los de hace más de 24 h y cuando está apagada', async () => {
    for (const args of [[1], [60, { setter_mode: 'human' }], [1500]] as [number, object?][]) { setup(...args); expect(await run()).toBe(0); }
    setup(60); applySettings({ chat: false });
    expect(await run()).toBe(0);
    expect(h.turn).not.toHaveBeenCalled();
  });
  it('lo atrasado no se contesta de madrugada en su país', async () => {
    setup(300, { phone: '+573001234567' });
    vi.setSystemTime(now);
    expect(await runUnanswered(db, 'o', 'https://x.es', Date.parse('2026-12-29T12:00:00Z'))).toBe(0);
    expect(await run()).toBe(1);
  });
  it('si no hace falta contestar, no insiste', async () => {
    setup(30, {}, {});
    h.db.wa_messages.unshift({ id: 'a', lead_id: 'l', direction: 'out', author: 'ai', status: 'sent', body: 'Hasta luego', created_at: t(-40) });
    h.turn.mockResolvedValue({ reply: null, handoff: false });
    await run(); await run();
    expect(h.turn).toHaveBeenCalledTimes(1);
  });
  it('tras tres fallos la pasa al equipo', async () => {
    setup(30);
    h.turn.mockRejectedValue(new Error('caída'));
    for (let i = 0; i < 5; i++) await run();
    expect(h.turn).toHaveBeenCalledTimes(3);
    expect(h.db.leads[0].setter_mode).toBe('human');
    expect(h.tg).toHaveLength(1);
  });
});
