import { describe, expect, it, vi, afterEach } from 'vitest';
import crypto from 'crypto';
import { parseInbound, validSignature, waRecipient, withinServiceWindow } from '@/lib/whatsappCloud';
import { buildSystemPrompt, setterTurn, toModelMessages } from '@/lib/setter/brain';
import { followupDue } from '@/lib/setter/engine';
import { setterKnowledge } from '@/lib/setter/knowledge';

const lead = { id: '11111111-1111-1111-1111-111111111111', name: 'Laura Pérez', phone: '+57 300 123 4567', email: 'l@x.com', status: 'contacted', notes: null, answers: { needs: ['Máster BIM Online'] }, message: '', created_at: '2026-12-17T10:00:00Z' };

describe('WhatsApp Cloud', () => {
  it('normaliza el destinatario y no adivina países', () => {
    expect(waRecipient('+57 300 123 4567')).toBe('573001234567');
    expect(waRecipient('600 112 233')).toBe('34600112233');
    expect(waRecipient('0054 9 11 5555 6666')).toBe('5491155556666');
    expect(waRecipient('11 5555 6666')).toBeNull(); // Buenos Aires sin +54: no se sabe el país
  });
  it('solo acepta avisos firmados con el secreto de la app', () => {
    const body = '{"a":1}';
    const sig = 'sha256=' + crypto.createHmac('sha256', 's3cr3t').update(body).digest('hex');
    expect(validSignature(body, sig, 's3cr3t')).toBe(true);
    expect(validSignature(body + ' ', sig, 's3cr3t')).toBe(false);
    expect(validSignature(body, sig, '')).toBe(false);
  });
  it('lee los mensajes entrantes e ignora los avisos de estado', () => {
    const payload = { entry: [{ changes: [{ value: { contacts: [{ wa_id: '573001234567', profile: { name: 'Laura' } }], messages: [{ id: 'wamid.1', from: '573001234567', timestamp: '1700000000', type: 'text', text: { body: 'Hola, ¿cuánto cuesta?' } }], statuses: [{ id: 'x' }] } }] }] };
    expect(parseInbound(payload)).toEqual([{ waId: 'wamid.1', from: '573001234567', name: 'Laura', text: 'Hola, ¿cuánto cuesta?', timestamp: 1700000000000 }]);
    expect(parseInbound({ entry: [{ changes: [{ value: { statuses: [{}] } }] }] })).toEqual([]);
  });
  it('la ventana de 24 h para texto libre', () => {
    const now = Date.parse('2026-12-18T12:00:00Z');
    expect(withinServiceWindow('2026-12-18T00:00:00Z', now)).toBe(true);
    expect(withinServiceWindow('2026-12-17T10:00:00Z', now)).toBe(false);
    expect(withinServiceWindow(null, now)).toBe(false);
  });
});

describe('setter', () => {
  it('el conocimiento y las instrucciones no llevan la cifra de nómina de las prácticas', () => {
    const k = setterKnowledge();
    expect(k).not.toMatch(/11\.000|nómina|€ al mes/i);
    expect(buildSystemPrompt(k)).toMatch(/No des nunca cifras de lo que se cobra/);
    expect(buildSystemPrompt(k)).toMatch(/Eres una inteligencia artificial/);
  });
  it('arma la conversación alternando turnos y con el contexto del lead primero', () => {
    const msgs = toModelMessages(lead as any, [
      { author: 'system', body: 'Primer contacto', created_at: '' },
      { author: 'lead', body: 'Hola', created_at: '' },
      { author: 'lead', body: '¿Es online?', created_at: '' },
    ]);
    expect(msgs.map((m) => m.role)).toEqual(['user', 'assistant', 'user']);
    expect(msgs[0].content).toMatch(/Contexto interno.*Laura Pérez.*Máster BIM Online/);
    expect(msgs[2].content).toBe('Hola\n¿Es online?');
  });
  it('recordatorios a 1, 3 y 7 días sin respuesta, y no si ya contestó', () => {
    const now = Date.parse('2026-12-18T10:00:00Z');
    const day = 86400000;
    expect(followupDue({ setter_followups: 0, last_contact_at: new Date(now - 1.1 * day).toISOString() }, now)).toBe(true);
    expect(followupDue({ setter_followups: 0, last_contact_at: new Date(now - 0.5 * day).toISOString() }, now)).toBe(false);
    expect(followupDue({ setter_followups: 1, last_contact_at: new Date(now - 1 * day).toISOString() }, now)).toBe(false);
    expect(followupDue({ setter_followups: 1, last_contact_at: new Date(now - 2.1 * day).toISOString() }, now)).toBe(true);
    expect(followupDue({ setter_followups: 3, last_contact_at: new Date(now - 30 * day).toISOString() }, now)).toBe(false);
    expect(followupDue({ setter_followups: 0, last_contact_at: new Date(now - 2 * day).toISOString(), wa_last_inbound_at: new Date(now - day).toISOString() }, now)).toBe(false);
  });
});

describe('un turno de la IA (Claude simulado)', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('guarda los datos en el CRM con la herramienta y devuelve el WhatsApp', async () => {
    process.env.ANTHROPIC_API_KEY = 'test';
    process.env.ENCRYPTION_SECRET = 'x'.repeat(40);
    const calls: any[] = [];
    vi.stubGlobal('fetch', async (_url: string, init: any) => {
      calls.push(JSON.parse(init.body));
      const first = calls.length === 1;
      return {
        ok: true,
        json: async () =>
          first
            ? { stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 't1', name: 'guardar_datos', input: { pais: 'Colombia', modalidad: 'online', resumen: 'Arquitecta en Colombia, quiere online' } }] }
            : { stop_reason: 'end_turn', content: [{ type: 'text', text: '¡Genial, Laura! ¿Qué estudiaste?' }] },
      };
    });
    const updates: any[] = [];
    const supabase: any = { from: () => ({ update: (u: any) => ({ eq: async () => { updates.push(u); return { error: null }; } }) }) };
    const r = await setterTurn(supabase, { ...lead } as any, [{ author: 'lead', body: 'Soy de Colombia y me interesa el online', created_at: '' }], 'https://www.idesie.com');
    expect(r.reply).toBe('¡Genial, Laura! ¿Qué estudiaste?');
    expect(updates[0].answers.setter).toEqual({ pais: 'Colombia', modalidad: 'online' });
    expect(updates[0].notes).toMatch(/IA: Arquitecta en Colombia/);
    expect(calls[1].messages.at(-1).content[0]).toMatchObject({ type: 'tool_result', tool_use_id: 't1' });
  });
});
