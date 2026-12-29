import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ leads: [] as any[], msgs: [] as any[], mails: [] as any[], wa: [] as any[], waOk: true, mailOk: true, meta: null as any }));
vi.mock('@/lib/supabaseAdmin', () => ({
  supabaseAdmin: {
    from: (t: string) => {
      const f: ((r: any) => boolean)[] = [];
      let patch: any = null;
      const run = () => { const hit = (t === 'leads' ? h.leads : []).filter((r) => f.every((x) => x(r))); if (patch) hit.forEach((r) => Object.assign(r, patch)); return hit.map((r) => ({ ...r })); };
      const q: any = {
        select: () => q, order: () => q, limit: () => q, update: (p: any) => { patch = p; return q; },
        insert: async (r: any) => { h.msgs.push(r); return { error: null }; },
        eq: (c: string, v: any) => { f.push((r) => r[c] === v); return q; }, in: (c: string, v: any[]) => { f.push((r) => v.includes(r[c])); return q; },
        maybeSingle: async () => ({ data: run()[0] ?? null }), then: (ok: any, ko: any) => Promise.resolve({ data: run(), error: null }).then(ok, ko),
      };
      return q;
    },
  },
}));
vi.mock('@/lib/admissionsServer', () => ({ listAdmissions: async () => ({ applications: [] }) }));
vi.mock('@/lib/leadMailer', () => ({ resolveLeadMailer: async () => ({ to: 'equipo@example.com' }), mailerFor: (m: any, to: string) => ({ ...m, to }), sendLeadMail: async (m: any, msg: any) => { if (!h.mailOk) throw new Error('caído'); h.mails.push({ to: m.to, ...msg }); } }));

import { matchTemplates, parseTemplate } from '@/lib/waTemplates';
import { forgetTemplates } from '@/lib/waTemplatesServer';
import { applySettings } from '@/lib/gisellaSettings';
import { dueKind, leadItem, leadMessages, listOutbox, runOutbox, toHtml } from '@/lib/outboxServer';

const now = Date.parse('2026-12-29T11:00:00Z');
const HR = 3600000;
const t = (hours: number) => new Date(now + hours * HR).toISOString();
const ID = '11111111-1111-4111-8111-111111111111';
const lead = (o: object = {}) => ({ id: ID, owner_id: 'o', name: 'Ana Ruiz', phone: '+34600000000', email: 'ana@example.com', status: 'contacted', notes: null, answers: {}, created_at: t(-90), updated_at: t(-30), setter_mode: 'ai', wa_last_inbound_at: null, setter_followups: 0, contact_attempts: 1, last_contact_at: t(-30), next_action_at: null, call_at: null, ...o });
const send = (o: object) => { const i = leadItem(h.leads[0], (o as any).kind || 'followup', now); return runOutbox('o', { id: i.id, rev: i.rev, subject: i.subject, text: i.text, ...o } as any, 'https://x.es', now); };

beforeEach(() => {
  forgetTemplates();
  applySettings(null);
  for (const [k, v] of Object.entries({ WHATSAPP_TOKEN: 't', WHATSAPP_PHONE_NUMBER_ID: '1', WHATSAPP_TEMPLATE_REMINDER: 'recordatorio', WHATSAPP_TEMPLATE_REMINDER_MEET: 'recordatorio_meet', WHATSAPP_TEMPLATE_FOLLOWUP: 'seguimiento' })) vi.stubEnv(k, v);
  vi.stubGlobal('fetch', vi.fn(async (u: any, o: any) => { if (!o.body) return new Response(JSON.stringify(u.includes('debug_token') ? { data: { granular_scopes: [{ scope: 'whatsapp_business_management', target_ids: ['99'] }] } } : h.meta ? { data: h.meta } : { error: { message: 'sin permiso' } }), { status: h.meta || u.includes('debug_token') ? 200 : 403 }); h.wa.push(JSON.parse(o.body)); return new Response(JSON.stringify(h.waOk ? { messages: [{ id: 'w' }] } : { error: { message: 'plantilla no encontrada' } }), { status: h.waOk ? 200 : 400 }); }));
});
afterEach(() => { Object.assign(h, { leads: [], msgs: [], mails: [], wa: [], waOk: true, mailOk: true, meta: null }); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe('qué toca', () => {
  it('recordatorio el día antes y otro en las últimas 3 horas, una vez cada uno', () => {
    expect(dueKind(lead({ call_at: t(26) }), now)).toBe('reminder');
    expect(dueKind(lead({ call_at: t(26), answers: { call_reminder_day: t(26) } }), now)).toBeNull();
    expect(dueKind(lead({ call_at: t(2), answers: { call_reminder_day: t(2) } }), now)).toBe('reminder');
    expect(dueKind(lead({ call_at: t(2), answers: { call_reminder: t(2) } }), now)).toBeNull();
    expect(dueKind(lead({ call_at: t(60) }), now)).toBeNull();
  });
  it('primer mensaje a los leads nuevos, tras 20 minutos', () => {
    const l = (h: number, o = {}) => lead({ status: 'new', last_contact_at: null, contact_attempts: 0, created_at: t(h), ...o });
    expect([dueKind(l(-1), now), dueKind(l(-0.1), now), dueKind(l(-24 * 20), now), dueKind(l(-1, { setter_mode: 'off' }), now)]).toEqual(['first', null, null, null]);
  });
  it('seguimiento solo a quien no contesta', () => {
    expect(dueKind(lead(), now)).toBe('followup');
    expect(dueKind(lead({ wa_last_inbound_at: t(-1) }), now)).toBeNull();
    expect(dueKind(lead({ setter_mode: 'off' }), now)).toBeNull();
    expect(dueKind(lead({ setter_followups: 3 }), now)).toBeNull();
    expect(dueKind(lead({ last_contact_at: t(-24 * 30) }), now)).toBeNull();
    expect(dueKind(lead({ next_action_at: t(48) }), now)).toBeNull();
    expect(dueKind(lead({ call_at: t(-2) }), now)).toBeNull();
    expect(dueKind(lead({ status: 'lost' }), now)).toBeNull();
  });
  it('quien escribió y se quedó sin respuesta no se pierde', () => {
    const l = lead({ wa_last_inbound_at: t(-80), last_contact_at: t(-81), next_action_at: t(10) });
    expect(dueKind(l, now)).toBe('followup');
    expect(leadItem(l, 'followup', now).why).toContain('sin respuesta');
    expect(leadItem(l, 'followup', now).text).toContain('Perdona');
    expect(dueKind({ ...l, setter_followups: 3 }, now)).toBeNull();
  });
  it('no te propone a quien está hablando con Gisella', () => {
    vi.stubEnv('ANTHROPIC_API_KEY', 'k');
    applySettings({ chat: true });
    const l = lead({ call_at: t(2), wa_last_inbound_at: t(-1) });
    expect(dueKind(l, now)).toBeNull();
    expect(leadItem(l, 'reminder', now).warn).toContain('Gisella está hablando');
    expect(dueKind({ ...l, setter_mode: 'human' }, now)).toBe('reminder');
    expect(dueKind({ ...l, wa_last_inbound_at: t(-30) }, now)).toBe('reminder');
    expect(dueKind({ ...l, call_at: t(0.5) }, now)).toBe('reminder');
  });
  it('primero la plantilla, y gratis si la conversación está abierta', () => {
    const l = lead({ call_at: t(2), answers: { meet: { url: 'https://meet.google.com/abc-defg-hij' } } });
    expect(leadItem(l, 'reminder', now).channels.map((c) => c.id)).toEqual(['template', 'email', 'phone']);
    expect(leadItem(l, 'reminder', now).template).toMatchObject({ suggested: 'recordatorio_meet', meetCode: 'abc-defg-hij' });
    expect(leadItem({ ...l, answers: {} }, 'reminder', now).template!.suggested).toBe('recordatorio');
    expect(leadItem({ ...l, wa_last_inbound_at: t(-1) }, 'reminder', now).channels.map((c) => c.id)).toEqual(['wa', 'email', 'phone', 'template']);
    expect(leadItem(lead({ email: '', phone: '600' }), 'followup', now).channels).toEqual([]);
  });
});

describe('enviar', () => {
  it('por email con el texto retocado, y no se puede repetir', async () => {
    h.leads = [lead()];
    const i = leadItem(h.leads[0], 'followup', now);
    const go = () => runOutbox('o', { id: i.id, rev: i.rev, channel: 'email', subject: 'Hola', text: 'Mira <b> https://x.es/a.' }, 'https://x.es', now);
    expect(await go()).toEqual({ ok: true });
    expect(h.mails[0]).toMatchObject({ to: 'ana@example.com', subject: 'Hola' });
    expect(h.mails[0].html).toContain('&lt;b&gt; <a href="https://x.es/a">https://x.es/a</a>.');
    expect(h.leads[0]).toMatchObject({ setter_followups: 1, contact_attempts: 2, next_action_at: t(48) });
    expect(h.leads[0].notes).toContain('Seguimiento: enviado por email');
    expect(await go()).toMatchObject({ ok: false, status: 409 });
    expect(h.mails).toHaveLength(1);
    expect((await listOutbox('o', 'https://x.es', now)).items).toEqual([]);
  });
  it('la plantilla solo sale si se elige, con el botón de la videollamada', async () => {
    h.leads = [lead({ call_at: t(2), answers: { meet: { url: 'https://meet.google.com/abc-defg-hij' } } })];
    expect(await send({ kind: 'reminder', channel: 'template', template: { name: 'recordatorio_meet', language: 'es', values: ['Ana', 'hoy', '14:00'], link: 'abc-defg-hij' } })).toEqual({ ok: true });
    expect(h.wa[0].template.name).toBe('recordatorio_meet');
    expect(h.wa[0].template.components[1].parameters[0].text).toBe('abc-defg-hij');
    expect(h.leads[0].answers.call_reminder).toBe(t(2));
    expect(h.msgs[0].body).toContain('plantilla «recordatorio_meet»');
    expect(h.leads[0].last_contact_at).toBe(t(-30));
  });
  it('usa el texto real de Meta y no deja enviar huecos vacíos ni plantillas sin aprobar', async () => {
    h.meta = [
      { name: 'oferta_enero', status: 'APPROVED', language: 'es_ES', category: 'MARKETING', parameter_format: 'NAMED', components: [{ type: 'BODY', text: 'Hola {{nombre}}, quedan plazas del {{curso}}.' }, { type: 'BUTTONS', buttons: [{ type: 'QUICK_REPLY', text: 'Me interesa' }] }] },
      { name: 'otra', status: 'PENDING', language: 'es', components: [{ type: 'BODY', text: 'x' }] },
    ];
    h.leads = [lead()];
    const t = (o: object) => send({ channel: 'template', template: { name: 'oferta_enero', language: 'es_ES', values: ['Ana', 'BIM\nonline'], link: '', ...o } });
    expect(await t({ values: ['Ana', ' '] })).toMatchObject({ status: 400 });
    expect(await t({ name: 'otra', language: 'es' })).toMatchObject({ status: 409 });
    expect(h.leads[0].setter_followups).toBe(0);
    expect(await t({})).toEqual({ ok: true });
    expect(h.wa[0].template).toEqual({ name: 'oferta_enero', language: { code: 'es_ES' }, components: [{ type: 'body', parameters: [{ type: 'text', parameter_name: 'nombre', text: 'Ana' }, { type: 'text', parameter_name: 'curso', text: 'BIM online' }] }] });
    expect(h.msgs[0].body).toBe('Hola Ana, quedan plazas del BIM online.\n\n(plantilla «oferta_enero»)');
  });
  it('encuentra la plantilla aunque no digan el nombre exacto', () => {
    const t = (name: string, language = 'es') => ({ name, language }) as any;
    const list = [t('seguimiento_admisiones'), t('seguimiento_admisiones', 'en'), t('recordatorio_llamada'), t('recordatorio_llamada_meet')];
    const names = (q: string) => matchTemplates(list, q).map((x) => `${x.name}/${x.language}`);
    expect(names('Seguimiento')).toEqual(['seguimiento_admisiones/es']);
    expect(names('recordatorio llamada')).toEqual(['recordatorio_llamada/es']);
    expect(names('recordatorio')).toHaveLength(2);
    expect([names('oferta'), names('')]).toEqual([[], []]);
  });
  it('descarta las que el CRM no sabe rellenar', () => {
    const base = { name: 'a', status: 'APPROVED', language: 'es', components: [{ type: 'BODY', text: '{{2}} y {{1}}' }] };
    expect(parseTemplate(base)!.vars).toEqual(['1', '2']);
    expect(parseTemplate({ ...base, components: [{ type: 'HEADER', format: 'IMAGE' }, ...base.components] })).toBeNull();
    expect(parseTemplate({ ...base, category: 'AUTHENTICATION' })).toBeNull();
  });
  it('si falla, lo dice y sigue pendiente', async () => {
    h.leads = [lead()];
    const before = { ...h.leads[0] };
    h.waOk = false;
    expect(await send({ channel: 'template', template: { name: 'seguimiento', language: 'es', values: ['Ana'], link: '' } })).toMatchObject({ error: 'No se ha enviado: plantilla no encontrada' });
    h.mailOk = false;
    expect(await send({ channel: 'email' })).toMatchObject({ ok: false });
    expect(h.leads[0]).toEqual(before);
  });
  it('desde el móvil solo se apunta; «no insistir más» no envía nada', async () => {
    h.leads = [lead()];
    expect(await send({ channel: 'phone' })).toEqual({ ok: true });
    expect(h.leads[0].notes).toContain('WhatsApp desde el móvil');
    h.leads = [lead()];
    expect(await send({ skip: true, channel: undefined })).toEqual({ ok: true });
    expect(dueKind(h.leads[0], now)).toBeNull();
    expect([h.wa.length, h.mails.length]).toEqual([0, 0]);
  });
  it('no toca a personas de otra cuenta, ni canales cerrados, ni textos vacíos', async () => {
    h.leads = [lead({ owner_id: 'otro' })];
    expect(await send({ channel: 'email' })).toMatchObject({ status: 404 });
    h.leads = [lead()];
    expect(await send({ channel: 'wa' })).toMatchObject({ status: 409 });
    expect(await send({ channel: 'email', text: ' ' })).toMatchObject({ status: 400 });
  });
  it('en la ficha sale primero el que toca', async () => {
    h.leads = [lead({ call_at: t(60) })];
    expect((await leadMessages('o', ID, now))!.map((i) => i.kind)[0]).toBe('reminder');
    h.leads = [lead({ last_contact_at: null })];
    expect((await leadMessages('o', ID, now))!.map((i) => i.kind)).toEqual(['first', 'followup', 'missed', 'free']);
  });
  it('toHtml no deja pasar etiquetas', () => expect(toHtml('<script>')).toBe('<p>&lt;script&gt;</p>'));
});
