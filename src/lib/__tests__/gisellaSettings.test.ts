import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ mails: [] as any[], tg: [] as string[], updates: [] as any[], rows: [] as any[], wa: [] as any[] }));
vi.mock('@/lib/leadMailer', () => ({ resolveLeadMailer: async () => ({ to: 'equipo@example.com' }), mailerFor: (m: any, to: string) => ({ ...m, to }), sendLeadMail: async (m: any, msg: any) => { h.mails.push({ to: m.to, ...msg }); return 'id'; } }));
vi.mock('@/lib/telegram', async (o) => ({ ...(await o<object>()), sendTelegram: async (t: string) => { h.tg.push(t); return true; } }));

import { canReplyInCrm } from '@/lib/conversation';
import { docReminderDue, docReminderEmail } from '@/lib/docReminders';
import { DEFAULT_SETTINGS, answersNow, applySettings, cleanSettings, dayAllowed, type GisellaSettings } from '@/lib/gisellaSettings';
import { buildSystemPrompt } from '@/lib/setter/brain';
import { reminderDue, runCallReminders, runFollowups, runPendingFirstContacts } from '@/lib/setter/engine';
import { sendTemplate } from '@/lib/whatsappCloud';

const now = Date.parse('2026-12-29T11:00:00Z'); // martes, 12:00 en Madrid
const H = 3600000;
const db = () => {
  const q: any = { select: () => q, eq: () => q, not: () => q, gte: () => q, insert: async () => ({ error: null }), lte: async () => ({ data: h.rows }), in: async () => ({ data: h.rows }), order: async () => ({ data: h.rows }), update: (u: any) => { h.updates.push(u); return q; } };
  return { from: () => q } as any;
};
const use = (o: Partial<GisellaSettings>) => applySettings({ ...DEFAULT_SETTINGS, ...o });
const lead = (o: object = {}) => ({ id: 'l1', name: 'Ana Ruiz', phone: '+34600000000', email: 'ana@example.com', status: 'call', call_at: new Date(now + 2 * H).toISOString(), answers: { meet: { url: 'https://meet.google.com/abc-defg-hij' } }, wa_last_inbound_at: null, ...o });
const cold = (o: object = {}) => lead({ setter_mode: 'ai', call_at: null, status: 'contacted', last_contact_at: new Date(now - 30 * H).toISOString(), setter_followups: 0, answers: {}, ...o });
const env = { WHATSAPP_TOKEN: 't', WHATSAPP_PHONE_NUMBER_ID: '1', ANTHROPIC_API_KEY: 'k', WHATSAPP_TEMPLATE_REMINDER: 'recordatorio', WHATSAPP_TEMPLATE_FOLLOWUP: 'seguimiento' };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(now);
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  vi.stubGlobal('fetch', vi.fn(async (_u: any, o: any) => { h.wa.push(JSON.parse(o.body)); return new Response(JSON.stringify({ messages: [{ id: 'w' }] }), { status: 200 }); }));
});
afterEach(() => { Object.assign(h, { mails: [], tg: [], updates: [], rows: [], wa: [] }); vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); applySettings(null); });

describe('ajustes', () => {
  it('sin nada guardado no escribe a nadie', () => {
    const s = applySettings(undefined);
    expect([s.chat, s.paid, s.first, s.followups, s.discard, s.docs]).toEqual([false, false, false, 0, false, false]);
  });
  it('descarta lo desconocido y ajusta lo que se sale', () => {
    const s = cleanSettings({ chat: 'sí', replyWhen: 'nunca', nudgeHours: 90, followups: -3, notes: 'x'.repeat(5000), templateFirst: 'Hola mundo; drop', otro: 1 });
    expect(s).toMatchObject({ chat: false, replyWhen: 'always', nudgeHours: 20, followups: 0, templateFirst: '' });
    expect(s.notes).toHaveLength(1500);
    expect('otro' in s).toBe(false);
  });
  it('solo cuando el equipo no está: noches y fines de semana', () => {
    const s = cleanSettings({ chat: true, replyWhen: 'offhours' });
    expect(answersNow(s, now)).toBe(false);
    expect(answersNow(s, Date.parse('2026-12-29T20:00:00Z'))).toBe(true);
    expect(answersNow(s, Date.parse('2027-01-02T11:00:00Z'))).toBe(true);
    expect(answersNow({ ...s, chat: false }, Date.parse('2027-01-02T11:00:00Z'))).toBe(false);
    expect(dayAllowed('Europe/Madrid', Date.parse('2027-01-02T11:00:00Z'), { ...s, weekends: false })).toBe(false);
  });
  it('las indicaciones llegan a sus instrucciones y no pueden saltarse las reglas', () => {
    const p = buildSystemPrompt('info', new Date(now), { notes: 'Pregunta por Madrid', avoid: 'otras escuelas' });
    expect(p).toContain('Pregunta por Madrid');
    expect(p).toContain('no contradiga las reglas que no puedes romper');
  });
});

describe('apagada', () => {
  it('no llama a Meta ni descarta a nadie', async () => {
    h.rows = [cold({ setter_followups: 3 })];
    expect(await sendTemplate('34600000000', 'x')).toMatchObject({ ok: false });
    expect(await runFollowups(db(), 'o')).toBe(0);
    expect(await runPendingFirstContacts(db(), 'o')).toBe(0);
    expect(h.wa).toHaveLength(0);
    expect(h.updates).toHaveLength(0);
  });
  it('desde el CRM solo se contesta a quien ha escrito en las últimas 24 h', () => {
    expect(canReplyInCrm({ wa_last_inbound_at: new Date(now - H).toISOString() }, now)).toBe(true);
    expect(canReplyInCrm({ wa_last_inbound_at: new Date(now - 30 * H).toISOString() }, now)).toBe(false);
  });
});

describe('recordatorios de llamada', () => {
  it('sin mensajes de pago y fuera de las 24 h, por email con el enlace', async () => {
    h.rows = [lead()];
    expect(await runCallReminders(db(), 'o', 'https://x.es', now)).toBe(1);
    expect(h.mails[0].html).toContain('href="https://meet.google.com/abc-defg-hij"');
    expect(h.wa).toHaveLength(0);
  });
  it('si ha escrito hace poco va por WhatsApp, gratis; con «ambos», también por email', async () => {
    h.rows = [lead({ wa_last_inbound_at: new Date(now - H).toISOString() })];
    await runCallReminders(db(), 'o', 'https://x.es', now);
    expect(h.wa[0].type).toBe('text');
    expect(h.mails).toHaveLength(0);
    use({ remindBy: 'both' });
    await runCallReminders(db(), 'o', 'https://x.es', now);
    expect([h.wa.length, h.mails.length]).toEqual([2, 1]);
  });
  it('con mensajes de pago usa la plantilla; si falla WhatsApp, email', async () => {
    use({ paid: true });
    h.rows = [lead({ answers: {} })];
    await runCallReminders(db(), 'o', 'https://x.es', now);
    expect(h.wa[0]).toMatchObject({ type: 'template', template: { name: 'recordatorio' } });
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"error":{"message":"no"}}', { status: 400 })));
    await runCallReminders(db(), 'o', 'https://x.es', now);
    expect(h.mails).toHaveLength(1);
  });
  it('el del día antes es aparte y se pide en los ajustes', async () => {
    const l = lead({ call_at: new Date(now + 24 * H).toISOString() });
    expect([reminderDue(l, now, 'day'), reminderDue(l, now)]).toEqual([true, false]);
    h.rows = [l];
    expect(await runCallReminders(db(), 'o', 'https://x.es', now)).toBe(0);
    use({ remindDayBefore: true });
    expect(await runCallReminders(db(), 'o', 'https://x.es', now)).toBe(1);
    expect(h.updates.at(-1).answers.call_reminder_day).toBe(l.call_at);
    expect(h.updates.at(-1).answers.call_reminder).toBeUndefined();
  });
  it('con «WhatsApp siempre» sale la plantilla del recordatorio y ninguna otra', async () => {
    vi.stubEnv('WHATSAPP_TEMPLATE_REMINDER_MEET', 'recordatorio_meet');
    use({ chat: true, followups: 1, remindBy: 'wa' });
    h.rows = [lead()];
    await runCallReminders(db(), 'o', 'https://x.es', now);
    expect(h.wa[0].template.name).toBe('recordatorio_meet');
    expect(h.wa[0].template.components[1].parameters[0].text).toBe('abc-defg-hij');
    expect(h.mails).toHaveLength(0);
    h.rows = [cold()];
    await runFollowups(db(), 'o');
    expect(h.wa).toHaveLength(1);
  });
  it('lo elegido en una llamada manda sobre lo general', async () => {
    const pick = (reminders: object) => { h.rows = [lead({ answers: { ...lead().answers, reminders } })]; };
    pick({ day: false, hours: false, by: 'auto', meet: true });
    expect(await runCallReminders(db(), 'o', 'https://x.es', now)).toBe(0);
    use({ remindHoursBefore: false });
    pick({ day: false, hours: true, by: 'wa', meet: false });
    expect(await runCallReminders(db(), 'o', 'https://x.es', now)).toBe(1);
    expect(h.wa[0].template.name).toBe('recordatorio');
    pick({ day: false, hours: true, by: 'email', meet: false });
    await runCallReminders(db(), 'o', 'https://x.es', now);
    expect(h.mails[0].html).not.toContain('meet.google');
    expect(h.updates.at(-1).answers.reminders.by).toBe('email');
    pick({ hours: true, by: 'paloma' });
    expect(await runCallReminders(db(), 'o', 'https://x.es', now)).toBe(0);
  });
  it('sin email ni WhatsApp avisa al equipo; apagados, nada', async () => {
    h.rows = [lead({ email: '' })];
    expect(await runCallReminders(db(), 'o', 'https://x.es', now)).toBe(0);
    expect(h.tg[0]).toContain('no tenemos su email');
    use({ remindHoursBefore: false });
    await runCallReminders(db(), 'o', 'https://x.es', now);
    expect(h.tg).toHaveLength(1);
  });
});

describe('seguimientos', () => {
  it('por WhatsApp con mensajes de pago y por email sin ellos', async () => {
    h.rows = [cold()];
    use({ chat: true, followups: 1, paid: true });
    expect(await runFollowups(db(), 'o')).toBe(1);
    expect(h.wa[0].template.name).toBe('seguimiento');
    use({ chat: true, followups: 1 });
    expect(await runFollowups(db(), 'o')).toBe(1);
    expect(h.mails[0].html).toContain('agendar-llamada');
  });
  it('al encenderla no escribe a conversaciones viejas, y no descarta si no se ha pedido', async () => {
    use({ chat: true, followups: 3, paid: true });
    h.rows = [cold({ last_contact_at: new Date(now - 20 * 24 * H).toISOString() }), cold({ last_contact_at: new Date(now - 20 * 24 * H).toISOString(), setter_followups: 3 })];
    expect(await runFollowups(db(), 'o')).toBe(0);
    expect(h.updates).toHaveLength(0);
    use({ chat: true, followups: 3, discard: true });
    await runFollowups(db(), 'o');
    expect(h.updates.map((u) => u.status)).toEqual(['lost']);
  });
});

describe('documentos de los alumnos', () => {
  const a = { status: 'draft', updatedAt: new Date(now - 4 * 24 * H).toISOString(), docs: { required: 3, uploaded: 1 } };
  it('respeta los días, el máximo y a quien ya ha terminado', () => {
    const o = { every: 3, max: 2 };
    expect(docReminderDue(a, { count: 0, at: null }, o, now)).toBe(true);
    expect(docReminderDue(a, { count: 1, at: new Date(now - 24 * H).toISOString() }, o, now)).toBe(false);
    expect(docReminderDue(a, { count: 2, at: null }, o, now)).toBe(false);
    expect(docReminderDue({ ...a, docs: { required: 3, uploaded: 3 } }, { count: 0, at: null }, o, now)).toBe(false);
    expect(docReminderDue({ ...a, status: 'accepted' }, { count: 0, at: null }, o, now)).toBe(false);
  });
  it('escapa el nombre', () => expect(docReminderEmail('<b>Ana', 2, false, 'https://x.es/alumnos').html).not.toContain('<b>'));
});
