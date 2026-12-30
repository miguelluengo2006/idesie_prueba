import { beforeEach, describe, expect, it, vi } from 'vitest';

// Estos tests describen la web con el máster online abierto; cerrado, en onlineStatus.test.ts
vi.mock('@/lib/onlineStatus', async (o) => ({ ...(await o<object>()), ONLINE_OPEN: true, onWaitlist: () => false }));
import { applySettings } from '../gisellaSettings';
import { situation, leadItem } from '../outboxServer';
import { LIBRARY, footerOf, libraryByName, libraryFills, metaPayload, statusOf } from '../waLibrary';
import { parseTemplate } from '../waTemplates';
import { forgetTemplates, requestTemplates } from '../waTemplatesServer';

const now = Date.parse('2026-12-29T11:00:00Z');
const t = (h: number) => new Date(now + h * 3600000).toISOString();
const lead = (o: object = {}) => ({ id: '11111111-1111-4111-8111-111111111111', name: 'ana ruiz', phone: '+34600000000', email: '', status: 'contacted', answers: { needs: ['Máster BIM Online'] }, created_at: t(-90), last_contact_at: t(-30), wa_last_inbound_at: null, setter_followups: 0, call_at: null, ...o });

describe('biblioteca de plantillas', () => {
  it('cumple lo que pide Meta: nombres, huecos seguidos, texto que no empieza ni acaba en hueco y límites', () => {
    expect(new Set(LIBRARY.map((x) => x.name)).size).toBe(LIBRARY.length);
    for (const x of LIBRARY) {
      expect(x.name).toMatch(/^[a-z0-9_]+$/);
      expect([...x.body.matchAll(/\{\{(\d)\}\}/g)].map((m) => Number(m[1])), x.name).toEqual(x.vars.map((_, i) => i + 1));
      expect(x.body, x.name).not.toMatch(/^\{\{|\}\}[.!?]?$|\}\}\s*\{\{/);
      expect(footerOf(x).length).toBeLessThanOrEqual(60);
      if (x.button) { expect(x.button.text.length).toBeLessThanOrEqual(25); expect(!!x.button.example).toBe(x.button.url.includes('{{1}}')); }
      expect(x.body).not.toMatch(/€|financ|cuota|plazos|garantiz|Tomás|Gisella/i);
    }
  });
  it('una vez aprobada, el CRM la sabe leer y rellenar', () => {
    for (const x of LIBRARY) expect(parseTemplate({ ...metaPayload(x), status: 'APPROVED' }), x.name).toMatchObject({ name: x.name, vars: x.vars.map((_, i) => String(i + 1)) });
    expect(libraryFills({ name: 'Ana', interest: 'Máster BIM' }).idesie_proximo_inicio).toEqual(['Ana', 'Máster BIM', '']);
  });
  it('propone la que toca en cada momento', () => {
    const top = (kind: any, o: object = {}) => { const s = situation(lead(o), kind, now); return [...s.before, ...s.after][0]; };
    expect(top('reminder', { call_at: t(26) })).toBe('idesie_llamada_recordatorio');
    expect(top('reminder', { call_at: t(3) })).toBe('idesie_llamada_hoy');
    expect(top('reminder', { call_at: t(3), answers: { meet: { url: 'https://meet.google.com/abc-defg-hij' } } })).toBe('idesie_llamada_video');
    expect(top('followup', { call_at: t(60) })).toBe('idesie_llamada_confirmada');
    expect(top('followup', { call_at: t(-40) })).toBe('idesie_despues_llamada');
    expect(top('followup', { wa_last_inbound_at: t(-28) })).toBe('idesie_sin_respuesta');
    expect(top('followup', { setter_followups: 2 })).toBe('idesie_ultimo_mensaje');
    expect(top('followup', { last_contact_at: t(-24 * 40) })).toBe('idesie_retomar');
    expect(top('followup', { status: 'admission' })).toBe('idesie_acceso_portal');
    expect(top('missed', { call_at: t(-1) })).toBe('idesie_no_asistio');
    expect(top('missed')).toBe('idesie_no_contesto');
    for (const n of LIBRARY.map((x) => x.name)) expect(libraryByName(n)).toBeTruthy();
  });
});

describe('pedirlas a Meta', () => {
  let posts: any[] = [];
  let answer: () => Response;
  beforeEach(() => {
    posts = []; answer = () => new Response('{"id":"1"}'); forgetTemplates(); applySettings(null);
    vi.stubEnv('WHATSAPP_TOKEN', 't'); vi.stubEnv('WHATSAPP_PHONE_NUMBER_ID', '1'); vi.stubEnv('WHATSAPP_WABA_ID', '99');
    vi.stubGlobal('fetch', vi.fn(async (u: string, o: any) => { if (o.method === 'POST') { posts.push([u, JSON.parse(o.body)]); return answer(); } return new Response(JSON.stringify({ data: [{ name: 'idesie_seguimiento', status: 'PENDING', components: [] }] })); }));
  });
  it('pide solo las que faltan y solo las de la biblioteca', async () => {
    expect(await requestTemplates(['idesie_seguimiento', 'idesie_retomar', 'otra'])).toEqual({ asked: ['idesie_retomar'], failed: [] });
    expect(posts).toHaveLength(1);
    expect(posts[0][0]).toContain('/99/message_templates');
    expect(posts[0][1]).toMatchObject({ name: 'idesie_retomar', category: 'MARKETING', language: 'es' });
  });
  it('sin permiso, lo explica y no insiste con las demás', async () => {
    answer = () => new Response('{"error":{"code":200,"message":"no"}}', { status: 403 });
    const r = await requestTemplates(['idesie_retomar', 'idesie_admitido']);
    expect([r.asked, r.failed.length, posts.length]).toEqual([[], 1, 1]);
    expect(r.failed[0].error).toContain('no tiene permiso');
  });
  it('con la llamada reservada lleva el enlace para cambiarla; sin ella, no', () => {
    const i = leadItem(lead({ call_at: t(3) }), 'reminder', now).template!;
    expect(i.manage).toMatch(/^11111111-.*\?t=[0-9a-f]{32}$/);
    expect(i.fills!.idesie_llamada_hoy).toEqual(['Ana', expect.stringContaining('15:00')]);
    expect(leadItem(lead(), 'followup', now).template!.manage).toBeNull();
    expect([statusOf(undefined), statusOf('APPROVED'), statusOf('PENDING'), statusOf('REJECTED'), statusOf('PAUSED')]).toEqual(['none', 'approved', 'pending', 'rejected', 'paused']);
  });
});
