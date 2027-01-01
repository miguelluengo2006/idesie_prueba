import { describe, expect, it } from 'vitest';
import { awaitingTomas, conversationState, inboxOrder, lastPreview, tomasFacts } from '@/lib/conversation';
import { DEFAULT_SETTINGS, applySettings } from '@/lib/gisellaSettings';
import { awaitingFirstContact } from '@/lib/setter/engine';

const now = Date.parse('2026-12-19T12:00:00Z');
const base = { status: 'new', created_at: '2026-12-19T10:00:00Z' };
const msg = (direction: 'in' | 'out', author: any, at = '2026-12-19T11:00:00Z') => ({ direction, author, body: 'hola', created_at: at });

describe('conversationState', () => {
  it('lead nuevo de Gisella sin mensajes: espera a Gisella', () => {
    expect(conversationState({ ...base, setter_mode: 'ai' }, now, true)).toBe('none'); // si Gisella no empieza, le toca al equipo
    applySettings({ ...DEFAULT_SETTINGS, manual: false, chat: true, paid: true, first: true });
    expect(conversationState({ ...base, setter_mode: 'ai' }, now)).toBe('awaiting_tomas');
    applySettings({ ...DEFAULT_SETTINGS, manual: false, chat: true, first: true }); // sin mensajes de pago no puede escribir la primera
    expect(conversationState({ ...base, setter_mode: 'ai' }, now)).toBe('none');
    applySettings(null);
    expect(awaitingTomas({ ...base, setter_mode: 'ai' }, now, true)).toBe(true);
    expect(awaitingTomas({ ...base, setter_mode: 'ai' }, now, false)).toBe(false);
  });
  it('sin prefijo de país le toca al equipo, no se queda esperando', () => {
    expect(awaitingTomas({ ...base, setter_mode: 'ai', phone: '300 000 0000' }, now, true)).toBe(false);
    expect(awaitingTomas({ ...base, setter_mode: 'ai', phone: '+57 300 000 0000' }, now, true)).toBe(true);
  });
  it('los antiguos (más de 10 días) ya no esperan a Gisella', () => {
    expect(conversationState({ ...base, created_at: '2026-12-01T10:00:00Z', setter_mode: 'ai' }, now)).toBe('none');
  });
  it('si ya se le contactó, no espera a Gisella', () => {
    expect(awaitingTomas({ ...base, setter_mode: 'ai', contact_attempts: 1 }, now, true)).toBe(false);
  });
  it('traspaso: la lleva el equipo y lo último es del lead', () => {
    expect(conversationState({ ...base, status: 'admission', setter_mode: 'human', wa_count: 3, wa_last: msg('in', 'lead') as any }, now)).toBe('needs_team');
  });
  it('equipo al día y Gisella', () => {
    expect(conversationState({ ...base, status: 'contacted', setter_mode: 'human', wa_count: 3, wa_last: msg('out', 'human') as any }, now)).toBe('team');
    expect(conversationState({ ...base, status: 'contacted', setter_mode: 'ai', wa_count: 3, wa_last: msg('out', 'ai') as any }, now, true)).toBe('tomas');
  });
  it('si Gisella no conversa, todo lo que escribe la gente le toca al equipo', () => {
    const ai = { ...base, status: 'contacted', setter_mode: 'ai' as const, wa_count: 3 };
    expect(conversationState({ ...ai, wa_last: msg('in', 'lead') as any }, now, false)).toBe('needs_team');
    expect(conversationState({ ...ai, wa_last: msg('out', 'system') as any }, now, false)).toBe('team');
    expect(conversationState({ ...base, setter_mode: 'ai' }, now, false)).toBe('none');
  });
  it('un descartado que escribe no cuenta como «te necesita»', () => {
    expect(conversationState({ ...base, status: 'lost', setter_mode: 'human', wa_count: 1, wa_last: msg('in', 'lead') as any }, now)).toBe('team');
  });
  it('con el WhatsApp en el móvil, el CRM no puede saber quién espera respuesta', () => {
    const l = { ...base, status: 'contacted', setter_mode: 'human' as const, wa_count: 3, wa_last: msg('in', 'lead') as any };
    expect(conversationState(l, now, false, true)).toBe('needs_team');
    expect(conversationState(l, now, false, false)).toBe('team');
  });
  it('si solo contesta fuera de horario, lo que llega en horario le toca al equipo', () => {
    applySettings({ ...DEFAULT_SETTINGS, manual: false, chat: true, replyWhen: 'offhours' });
    const l = { ...base, status: 'contacted', setter_mode: 'ai' as const, wa_count: 3, wa_last: msg('in', 'lead') as any };
    expect(conversationState(l, Date.parse('2026-12-29T10:00:00Z'))).toBe('needs_team');
    expect(conversationState(l, Date.parse('2026-12-29T22:00:00Z'))).toBe('tomas');
    applySettings(null);
  });
  it('pausado', () => {
    expect(conversationState({ ...base, setter_mode: 'off' }, now)).toBe('paused');
  });
});

describe('ayudas de la bandeja', () => {
  it('vista previa con autor y sin el aviso de fallo', () => {
    expect(lastPreview({ ...base, wa_last: { ...msg('out', 'ai'), body: 'Hola\n\n[No enviado: error]' } as any })).toBe('Gisella: Hola');
    expect(lastPreview({ ...base, wa_last: msg('in', 'lead') as any })).toBe('hola');
  });
  it('datos de Gisella legibles', () => {
    expect(tomasFacts({ ...base, answers: { setter: { titulacion: 'Arquitecta', modalidad: 'online' } } })).toEqual([
      { label: 'Perfil', value: 'Arquitecta' },
      { label: 'Modalidad', value: 'Online' },
    ]);
  });
  it('primero quien te necesita', () => {
    const a = { ...base, id: 'a', setter_mode: 'ai' as const, wa_count: 1, wa_last: msg('out', 'ai', '2026-12-19T11:59:00Z') as any };
    const b = { ...base, id: 'b', status: 'contacted', setter_mode: 'human' as const, wa_count: 1, wa_last: msg('in', 'lead', '2026-12-18T09:00:00Z') as any };
    expect(inboxOrder([a, b], now).map((x) => x.id)).toEqual(['b', 'a']);
  });
});

describe('«No hace falta contestar»', () => {
  it('deja de esperar al equipo hasta que vuelva a escribir', () => {
    const l = { ...base, status: 'contacted', setter_mode: 'human' as const, wa_last: msg('in', 'lead') };
    expect(conversationState(l, now)).toBe('needs_team');
    expect(conversationState({ ...l, answers: { wa_done: '2026-12-19T11:30:00Z' } }, now)).toBe('team');
    expect(conversationState({ ...l, answers: { wa_done: '2026-12-19T10:30:00Z' } }, now)).toBe('needs_team');
  });
});

describe('awaitingFirstContact (motor)', () => {
  it('coincide con la bandeja', () => {
    expect(awaitingFirstContact({ ...base, setter_mode: 'ai' }, now, true)).toBe(true);
    expect(awaitingFirstContact({ ...base, setter_mode: 'human' }, now, true)).toBe(false);
  });
});
