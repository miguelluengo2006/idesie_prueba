import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ago, readMessage, tokens, waitingFirst, windowEnd } from '../chatView';
import { recordStatus } from '../setter/engine';
import { parseInbound, parseStatuses } from '../whatsappCloud';

const now = Date.parse('2027-01-01T12:00:00Z');
const t = (h: number) => new Date(now + h * 3600000).toISOString();

describe('cómo se lee un mensaje', () => {
  it('separa adjunto, plantilla y fallo de lo que se dijo', () => {
    expect(readMessage({ body: 'Hola Ana\n\n(plantilla «idesie_no_asistio»)' })).toEqual({ text: 'Hola Ana', media: null, template: 'No se presentó a su llamada', failed: null });
    expect(readMessage({ body: 'Hola\n\n(plantilla «mia»)\n\n[No enviado: sin WhatsApp]', status: 'failed' })).toMatchObject({ text: 'Hola', template: 'mia', failed: 'sin WhatsApp' });
    expect(readMessage({ body: '[image sin texto]\nMi título' })).toMatchObject({ media: 'Foto', text: 'Mi título' });
    expect(readMessage({ body: 'x', status: 'failed' }).failed).toBeTruthy();
  });
  it('enlaces y negritas, sin interpretar nada más', () => {
    expect(tokens('Mira https://x.es/a?b=1. *Hoy* y 3*4*5')).toEqual([{ t: 'text', v: 'Mira ' }, { t: 'link', v: 'https://x.es/a?b=1', href: 'https://x.es/a?b=1' }, { t: 'text', v: '. ' }, { t: 'bold', v: 'Hoy' }, { t: 'text', v: ' y 3' }, { t: 'bold', v: '4' }, { t: 'text', v: '5' }]);
    expect(tokens('<img src=x> javascript:alert(1)').every((x) => x.t === 'text')).toBe(true);
  });
});

describe('quién espera', () => {
  it('antes a quien se le acaba el plazo; los cerrados, al final', () => {
    const l = (id: string, h: number, o = {}) => ({ id, status: 'contacted', setter_mode: 'human' as const, created_at: t(-99), wa_last_inbound_at: t(h), wa_count: 1, wa_last: { direction: 'in' as const, author: 'lead' as const, body: 'x', created_at: t(h) }, ...o });
    const rows = [l('reciente', -1), l('cerrado', -40), l('urgente', -22), l('al-dia', -1, { wa_last: { direction: 'out', author: 'human', body: 'x', created_at: t(0) } })];
    expect(waitingFirst(rows as any[], now).map((x) => x.id)).toEqual(['urgente', 'reciente', 'cerrado']);
    expect([windowEnd(t(-23), now), windowEnd(t(-24), now), windowEnd(null, now)]).toEqual([now + 0.5 * 3600000, null, null]);
    expect([ago(now - 1000, now), ago(now - 59 * 60000, now), ago(now - 30 * 3600000, now), ago(now - 72 * 3600000, now)]).toEqual(['ahora', '59 min', '30 h', '3 días']);
  });
});

describe('avisos de entrega de Meta', () => {
  const wrap = (statuses: any[]) => ({ entry: [{ changes: [{ value: { statuses } }] }] });
  it('lee entregado, leído y el motivo del fallo; lo demás se ignora', () => {
    expect(parseStatuses(wrap([{ id: 'a', status: 'sent' }, { id: 'b', status: 'read' }, { id: 'c', status: 'failed', errors: [{ code: 131049 }] }, { status: 'read' }]))).toEqual([{ waId: 'b', status: 'read' }, { waId: 'c', status: 'failed', why: expect.stringContaining('marketing') }]);
    expect([parseStatuses(null), parseStatuses({}), parseInbound(wrap([{ id: 'a', status: 'read' }]))]).toEqual([[], [], []]);
    expect(parseInbound({ entry: [{ changes: [{ value: { messages: [{ id: '1', from: '34', type: 'image', image: { caption: 'DNI' } }] } }] }] })[0].text).toBe('[image sin texto]\nDNI');
  });
  let row: any;
  const db: any = { from: () => { const f: ((r: any) => boolean)[] = []; let patch: any; const run = () => { const ok = f.every((x) => x(row)); if (ok && patch) Object.assign(row, patch); return ok ? row : null; }; const q: any = { update: (p: any) => { patch = p; return q; }, select: () => q, eq: (c: string, v: any) => { f.push((r) => r[c] === v); return q; }, in: (c: string, v: any[]) => { f.push((r) => v.includes(r[c])); return q; }, maybeSingle: async () => ({ data: run() && { ...row } }), then: (ok: any) => Promise.resolve({ data: run() }).then(ok) }; return q; } };
  beforeEach(() => { vi.restoreAllMocks(); row = { id: 1, wa_message_id: 'w', direction: 'out', status: 'sent', body: 'Hola' }; });
  it('nunca va hacia atrás aunque lleguen desordenados', async () => {
    await recordStatus(db, { waId: 'w', status: 'read' });
    await recordStatus(db, { waId: 'w', status: 'delivered' });
    await recordStatus(db, { waId: 'w', status: 'failed', why: 'x' });
    expect(row).toMatchObject({ status: 'read', body: 'Hola' });
  });
  it('si no se entrega, queda dicho por qué, una sola vez', async () => {
    await recordStatus(db, { waId: 'w', status: 'failed', why: 'no tiene [WhatsApp]' });
    await recordStatus(db, { waId: 'w', status: 'failed', why: 'otra' });
    expect(row.status).toBe('failed');
    expect(readMessage(row)).toMatchObject({ text: 'Hola', failed: 'no tiene WhatsApp' });
  });
});
