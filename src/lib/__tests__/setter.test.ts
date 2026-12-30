import { describe, expect, it, vi, afterEach } from 'vitest';

// Estos tests describen la web con el máster online abierto; cerrado, en onlineStatus.test.ts
vi.mock('@/lib/onlineStatus', async (o) => ({ ...(await o<object>()), ONLINE_OPEN: true, onWaitlist: () => false }));
import crypto from 'crypto';
import { parseInbound, validSignature, waRecipient, withinServiceWindow } from '@/lib/whatsappCloud';
import { bookedCall, buildSystemPrompt, crmNotes, setterTurn, toModelMessages } from '@/lib/setter/brain';
import { followupDue } from '@/lib/setter/engine';
import { setterKnowledge } from '@/lib/setter/knowledge';

const lead = { id: '11111111-1111-1111-1111-111111111111', name: 'Laura Pérez', phone: '+57 300 123 4567', email: 'l@x.com', status: 'contacted', notes: null, answers: { needs: ['Máster BIM Online'] }, message: '', created_at: '2026-12-17T10:00:00Z' };

describe('WhatsApp Cloud', () => {
  it('normaliza el destinatario y no adivina países', () => {
    expect(waRecipient('+57 300 123 4567')).toBe('573001234567');
    expect(waRecipient('600 112 233')).toBe('34600112233');
    expect(waRecipient('0054 9 11 5555 6666')).toBe('5491155556666');
    expect(waRecipient('011 5555 6666')).toBeNull(); // marcado desde dentro de Argentina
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
    expect(followupDue({ setter_followups: 1, last_contact_at: new Date(now - 2.1 * day).toISOString() }, now)).toBe(false); // solo un seguimiento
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
    expect(r.reply).toBe('¿Qué estudiaste?');
    expect(updates[0].answers.setter).toEqual({ pais: 'Colombia', modalidad: 'online' });
    expect(updates[0].notes).toMatch(/IA: Arquitecta en Colombia/);
    expect(calls[1].messages.at(-1).content[0]).toMatchObject({ type: 'tool_result', tool_use_id: 't1' });
  });
});

describe('memoria del CRM', () => {
  const now = new Date('2026-12-18T10:00:00Z');
  const base = { id: 'l1', name: 'Ana', phone: '600000000', email: null, status: 'call', answers: {}, message: null, created_at: '2026-12-10T10:00:00Z' };

  it('mete las notas del equipo y la llamada reservada en el contexto', () => {
    const lead = { ...base, notes: '[17/12] Marcos: llamada, arquitecta, quiere online', call_at: '2026-12-20T16:30:00Z' };
    const ctx = toModelMessages(lead, [{ author: 'lead', body: 'hola', created_at: '2026-12-18T09:00:00Z' }], now)[0].content;
    expect(ctx).toContain('arquitecta, quiere online');
    expect(ctx).toContain('llamada reservada');
    expect(ctx).toContain('17:30'); // 16:30 UTC = 17:30 en Madrid
  });

  it('no habla de llamadas pasadas ni de notas vacías', () => {
    expect(bookedCall('2026-12-01T10:00:00Z', now)).toBe('');
    expect(bookedCall(null, now)).toBe('');
    expect(crmNotes('')).toBe('');
  });

  it('se queda con lo último de las notas largas, por líneas enteras', () => {
    const notes = Array.from({ length: 200 }, (_, i) => `[línea ${i}] algo que pasó con este lead`).join('\n');
    const out = crmNotes(notes);
    expect(out).toContain('[línea 199]');
    expect(out).not.toContain('[línea 0]');
    expect(out.length).toBeLessThan(1800);
    expect(out.split('\n')[1]).toMatch(/^\[línea \d+\]/);
  });
});

describe('Gisella', () => {
  it('se presenta como Gisella, del equipo de admisiones, sin decir que es una persona, vende y contesta primero', () => {
    const p = buildSystemPrompt(setterKnowledge());
    expect(p).toContain('Te llamas Gisella');
    expect(p).toContain('Soy Gisella, del equipo de admisiones de IDESIE');
    expect(p).toContain('nunca afirmes ni des a entender que eres una persona');
    expect(p).toMatch(/Tu trabajo es vender el máster a quien le encaja/);
    expect(p).toMatch(/Nada de trucos para meter prisa/);
    expect(p).toMatch(/Responde siempre primero a lo que te ha preguntado/);
    expect(p).toMatch(/Nunca hables de precios/);
  });

  it('con el precio de la tienda solo da el del online; el presencial sigue sin cifra', () => {
    const p = buildSystemPrompt(setterKnowledge(), new Date(), { onlinePrice: '2.200 €, IVA incluido', lessons: ['Contesta antes de preguntar.'] });
    expect(p).toContain('Máster BIM Online: 2.200 €');
    expect(p).toMatch(/Del presencial no des precio ni reserva/);
    expect(p).not.toMatch(/15\.000/);
    expect(p).toMatch(/No des nunca cifras de lo que se cobra/);
    expect(p).toContain('- Contesta antes de preguntar.');
    expect(p.indexOf('Reglas que no puedes romper')).toBeLessThan(p.indexOf('Contesta antes de preguntar.'));
  });

  it('solo comparte los enlaces de la lista y conoce el temario', () => {
    const p = buildSystemPrompt(setterKnowledge(), new Date(), { site: 'https://www.idesie.com/' });
    expect(p).toContain('https://www.idesie.com/tienda/master-bim-online');
    expect(p).toContain('https://www.idesie.com/landing?modalidad=online#temario');
    expect(p).not.toContain('idesie.com//');
    expect(p).toContain('BIM Construction: Planificación y control');
    const m = toModelMessages({ ...lead, answers: { needs: ['Máster BIM Online'], quiz: { goal: 'Cambiar de sector' } } } as any, []);
    expect(m[0].content).toContain('Busca: Cambiar de sector');
  });

  it('a la hora de la llamada no dice que sigue en pie, y pasa al equipo si no le han llamado', () => {
    const at = '2026-12-28T15:00:00Z';
    expect(bookedCall(at, new Date('2026-12-28T10:00:00Z'))).toContain('Ya tiene una llamada reservada');
    for (const t of ['2026-12-28T15:00:30Z', '2026-12-28T15:45:00Z']) expect(bookedCall(at, new Date(t))).toMatch(/enseguida.*pasar_a_persona/);
    expect(bookedCall(at, new Date('2026-12-28T19:00:00Z'))).toBe('');
  });

  it('no conoce ningún precio, reserva ni financiación', () => {
    const k = setterKnowledge();
    expect(k).not.toMatch(/€|\bprecio|IVA incluido|se reserva con|financiaci/i);
  });
});

import { awaitingFirstContact, nextNudge } from '@/lib/setter/engine';

describe('nextNudge: qué toca a quien no contesta', () => {
  const now = Date.parse('2026-12-21T08:30:00Z');
  const hAgo = (n: number) => new Date(now - n * 3600000).toISOString();
  it('nada si ya tiene llamada reservada', () => {
    expect(nextNudge({ setter_followups: 0, last_contact_at: hAgo(48), call_at: '2026-12-22T15:00:00Z' }, now)).toBeNull();
    expect(nextNudge({ setter_followups: 0, last_contact_at: hAgo(6), wa_last_inbound_at: hAgo(7), call_at: '2026-12-22T15:00:00Z' }, now)).toBeNull();
  });
  it('conversación parada con la ventana abierta: escribe Gisella', () => {
    expect(nextNudge({ setter_followups: 0, last_contact_at: hAgo(6), wa_last_inbound_at: hAgo(6.1) }, now)).toBe('ai');
  });
  it('no tan pronto, ni dos veces, ni con la ventana cerrada', () => {
    expect(nextNudge({ setter_followups: 0, last_contact_at: hAgo(2), wa_last_inbound_at: hAgo(2.1) }, now)).toBeNull();
    expect(nextNudge({ setter_followups: 1, last_contact_at: hAgo(6), wa_last_inbound_at: hAgo(10) }, now)).toBeNull();
    expect(nextNudge({ setter_followups: 0, last_contact_at: hAgo(25), wa_last_inbound_at: hAgo(26) }, now)).toBe('template');
  });
  it('si ya contestó, no es un recordatorio', () => {
    expect(nextNudge({ setter_followups: 0, last_contact_at: hAgo(10), wa_last_inbound_at: hAgo(9) }, now)).toBeNull();
  });
  it('sin conversación: plantilla por días', () => {
    expect(nextNudge({ setter_followups: 0, last_contact_at: hAgo(26) }, now)).toBe('template');
    expect(nextNudge({ setter_followups: 0, last_contact_at: hAgo(6) }, now)).toBeNull();
  });
  it('el primer mensaje no va a quien ya ha reservado', () => {
    expect(awaitingFirstContact({ setter_mode: 'ai', status: 'new', created_at: hAgo(5), call_at: '2026-12-22T15:00:00Z' }, now)).toBe(false);
    expect(awaitingFirstContact({ setter_mode: 'ai', status: 'new', created_at: hAgo(5) }, now, true)).toBe(true);
    expect(awaitingFirstContact({ setter_mode: 'ai', status: 'new', created_at: hAgo(5) }, now, false)).toBe(false);
  });
});

import { naturalize } from '@/lib/setter/brain';
describe('naturalize', () => {
  it.each([
    ['¡Perfecto! Te cuento cómo funciona el online.', 'Te cuento cómo funciona el online.'],
    ['Perfecto, Lorena. ¿Desde qué país escribes?', '¿Desde qué país escribes?'],
    ['Genial, ¿y qué te interesa más, online o presencial?', '¿Y qué te interesa más, online o presencial?'],
    ['Claro, el máster tiene prácticas en empresa.', 'El máster tiene prácticas en empresa.'],
  ])('quita la muletilla: %s', (input, out) => expect(naturalize(input)).toBe(out));
  it('no toca frases que no empiezan con muletilla o que son solo eso', () => {
    expect(naturalize('Entiendo que trabajas por las mañanas, ¿verdad?')).toBe('Entiendo que trabajas por las mañanas, ¿verdad?');
    expect(naturalize('¡Perfecto!')).toBe('¡Perfecto!');
    expect(naturalize('Dieciocho años de delineante dan mucha base.')).toBe('Dieciocho años de delineante dan mucha base.');
  });
});

describe('nextNudge: un solo seguimiento y luego descarte', () => {
  const now = Date.parse('2026-12-27T10:00:00Z');
  const hAgo = (h: number) => new Date(now - h * 3600000).toISOString();
  it('tras el seguimiento sin respuesta, descarta a los 3 días', () => {
    expect(nextNudge({ setter_followups: 1, last_contact_at: hAgo(48) }, now)).toBeNull();
    expect(nextNudge({ setter_followups: 1, last_contact_at: hAgo(72) }, now)).toBe('discard');
    expect(nextNudge({ setter_followups: 3, last_contact_at: hAgo(80), wa_last_inbound_at: hAgo(200) }, now)).toBe('discard');
  });
  it('no descarta si contestó, si tiene llamada o si lo dejó para más adelante', () => {
    expect(nextNudge({ setter_followups: 1, last_contact_at: hAgo(80), wa_last_inbound_at: hAgo(70) }, now)).toBeNull();
    expect(nextNudge({ setter_followups: 1, last_contact_at: hAgo(80), call_at: '2027-01-02T14:00:00Z' }, now)).toBeNull();
    expect(nextNudge({ setter_followups: 1, last_contact_at: hAgo(80), status: 'followup' }, now)).toBeNull();
  });
});
