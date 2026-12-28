import { afterEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ mails: [] as any[], tg: [] as string[], updates: [] as any[], rows: [] as any[] }));
vi.mock('@/lib/leadMailer', () => ({ resolveLeadMailer: async () => ({ to: 'equipo@example.com' }), mailerFor: (m: any, to: string) => ({ ...m, to }), sendLeadMail: async (m: any, msg: any) => { h.mails.push({ to: m.to, ...msg }); return 'id'; } }));
vi.mock('@/lib/telegram', async (o) => ({ ...(await o<object>()), sendTelegram: async (t: string) => { h.tg.push(t); return true; } }));

import { TOMAS_CHATS, TOMAS_STARTS, WA_TEMPLATES, canReplyInCrm } from '@/lib/conversation';
import { runCallReminders, runFollowups, runPendingFirstContacts } from '@/lib/setter/engine';
import { sendTemplate } from '@/lib/whatsappCloud';

const now = Date.parse('2026-12-29T10:00:00Z');
const db = () => {
  const q: any = { select: () => q, eq: () => q, not: () => q, gte: () => q, lte: async () => ({ data: h.rows }), in: async () => ({ data: h.rows }), order: async () => ({ data: h.rows }), update: (u: any) => { h.updates.push(u); return q; }, then: undefined };
  return { from: () => q } as any;
};
const lead = { id: 'l1', name: 'Ana Ruiz', phone: '+34600000000', email: 'ana@example.com', status: 'call', call_at: new Date(now + 2 * 3600000).toISOString(), answers: { meet: { url: 'https://meet.google.com/abc-defg-hij' } }, wa_last_inbound_at: null };
afterEach(() => { Object.assign(h, { mails: [], tg: [], updates: [], rows: [] }); vi.unstubAllGlobals(); });

describe('WhatsApp sin mensajes automáticos', () => {
  it('nada de conversación automática ni plantillas: no se llama a Meta', async () => {
    const f = vi.fn(); vi.stubGlobal('fetch', f);
    expect([TOMAS_CHATS, TOMAS_STARTS, WA_TEMPLATES]).toEqual([false, false, false]);
    expect(await sendTemplate('34600000000', 'x')).toMatchObject({ ok: false });
    h.rows = [{ ...lead, setter_mode: 'ai', call_at: null, status: 'contacted', last_contact_at: '2026-12-01T10:00:00Z', setter_followups: 3 }];
    expect(await runFollowups(db(), 'o')).toBe(0);
    expect(await runPendingFirstContacts(db(), 'o')).toBe(0);
    expect(f).not.toHaveBeenCalled();
    expect(h.updates).toHaveLength(0); // tampoco descarta a nadie
  });
  it('el recordatorio de la llamada sale por email, con el enlace de Meet', async () => {
    h.rows = [lead];
    expect(await runCallReminders(db(), 'o', 'https://x.es', now)).toBe(1);
    expect(h.mails[0].to).toBe('ana@example.com');
    expect(h.mails[0].html).toContain('href="https://meet.google.com/abc-defg-hij"');
    expect(h.tg).toHaveLength(0);
  });
  it('sin email, avisa al equipo para que le recuerde la llamada', async () => {
    h.rows = [{ ...lead, email: '' }];
    expect(await runCallReminders(db(), 'o', 'https://x.es', now)).toBe(0);
    expect(h.tg[0]).toContain('no tenemos su email');
  });
  it('desde el CRM solo se contesta a quien ha escrito en las últimas 24 h', () => {
    expect(canReplyInCrm({ wa_last_inbound_at: new Date(now - 3600000).toISOString() }, now)).toBe(true);
    expect(canReplyInCrm({ wa_last_inbound_at: new Date(now - 30 * 3600000).toISOString() }, now)).toBe(false);
    expect(canReplyInCrm({ wa_last_inbound_at: null }, now)).toBe(false);
  });
});
