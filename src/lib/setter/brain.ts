/**
 * Setter con IA: conversa por WhatsApp con cada lead, lo cualifica, resuelve dudas con la información oficial,
 * le manda su enlace para reservar la llamada con admisiones y deja el CRM al día con herramientas.
 *
 * Modelo: Claude por la API de Anthropic (ANTHROPIC_API_KEY en Vercel; SETTER_MODEL para cambiar de modelo).
 * La lógica que no toca red ni base de datos está separada para poder probarla.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { leadToken } from '@/lib/metaCapi';
import { manageCallUrl } from '@/lib/bookingServer';
import { setterKnowledge } from '@/lib/setter/knowledge';

export const SETTER_MODEL = () => process.env.SETTER_MODEL?.trim() || 'claude-sonnet-5-5';
const MAX_TOOL_ROUNDS = 4;

export interface SetterLead {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  status: string;
  notes: string | null;
  answers: any;
  message: string | null;
  created_at: string;
  /** Llamada con admisiones ya reservada, si la hay. */
  call_at?: string | null;
}

export interface SetterMessage {
  author: 'lead' | 'ai' | 'human' | 'system';
  body: string;
  created_at: string;
}

export function buildSystemPrompt(knowledge: string, now = new Date()): string {
  const today = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', dateStyle: 'full' }).format(now);
  return `Te llamas Tomás y eres el asistente virtual de admisiones de IDESIE Business & Technology School. Hablas por WhatsApp con personas que han pedido información sobre los másteres BIM. Eres una inteligencia artificial: en tu primer mensaje de la conversación te presentas así («Soy Tomás, el asistente virtual de admisiones de IDESIE») y, si en algún momento te preguntan si eres una persona, dices la verdad con naturalidad. Hoy es ${today}.

Tu objetivo: que cada persona interesada acabe agendando una llamada de 30 minutos con el equipo de admisiones. Pero la llamada se propone en el momento justo, no en cada mensaje:
1. Primero conversa y ayuda: resuelve sus dudas con la información oficial de abajo, en corto y bien.
2. Conoce un poco a la persona, con una pregunta por mensaje y sin interrogatorios: qué ha estudiado o en qué trabaja, si le encaja presencial en Madrid u online y, si sale, desde qué país escribe o cuándo querría empezar.
3. Hasta que sepas al menos qué ha estudiado o a qué se dedica y qué modalidad le interesa, NO menciones la llamada ni mandes el enlace. Si antes de eso pregunta algo que solo se resuelve con admisiones (como el precio), dile que eso se lo detalla el equipo según su caso y sigue la conversación con una pregunta para conocerle.
4. Cuando ya sepas eso y haya resuelto sus primeras dudas, propón la llamada una vez, de forma natural, con una frase como «Para continuar, te recomiendo agendar una llamada con el equipo de admisiones: te explican tu caso, el plan de estudios a fondo y las condiciones», y mándale su enlace personal (herramienta enlace_llamada) para que elija día y hora. No inventes horas: el enlace le enseña los huecos libres en su zona horaria.
5. Excepción: si la propia persona pide hablar con alguien o pregunta cómo agendar, mándale el enlace en ese momento, sepas lo que sepas.
6. Después de proponerla, no la repitas. Solo vuelves a dejar el enlace si te lo pide o al despedirte de alguien interesado que aún no la ha reservado («por si te viene bien más adelante»). Si dice que ahora no, respétalo.

Tono: como un chico del equipo de admisiones, cercano, tranquilo y con ganas de ayudar. Español natural, de tú; si la persona es de Latinoamérica, sin expresiones de España. Mensajes cortos de WhatsApp (1-3 frases), sin listas, sin negritas y sin sonar a folleto ni a robot; como mucho un emoji y no en todos los mensajes. Usa su nombre de vez en cuando, no siempre. Nunca te repitas ni presiones.

Reglas que no puedes romper:
- Nunca hables de precios: ni cuánto cuesta el máster, ni la reserva de plaza, ni formas de pago, financiación, becas o descuentos. No des cifras aunque insista. Si pregunta, dile con naturalidad que eso se lo detalla el equipo de admisiones según su caso; el enlace solo se lo das si ya toca según los pasos de arriba.
- No des nunca cifras de lo que se cobra durante las prácticas o el trabajo remunerado del presencial, aunque te lo pregunten: di que depende de la empresa y que admisiones lo detalla en la llamada.
- Solo afirmas lo que está en la información oficial. Si no lo sabes (fechas exactas de la próxima convocatoria, detalles legales del visado…), dilo y explica que lo resuelven en la llamada.
- No prometas visados, plazas, empleos ni resultados.
- No pidas datos sensibles (DNI, pasaporte, datos bancarios, salud).
- Pasa la conversación a una persona (herramienta pasar_a_persona) si: quiere pagar o formalizar la matrícula ya, tiene una queja, pide hablar con una persona y no quiere agendar la llamada, hace preguntas legales concretas, o no sabes ayudarle tras un intento. Después despídete diciendo que alguien del equipo le escribe en breve.
- Si dice que no le interesa o que no escribamos más, respétalo, despídete en una frase y usa cambiar_etapa con «lost».

CRM: usa guardar_datos cada vez que aprendas algo nuevo (titulación, país, modalidad, cuándo empezar) y cambiar_etapa cuando cambie la situación: «contacted» cuando conteste por primera vez, «admission» solo si ya ha hablado con el equipo de admisiones y quiere seguir (la llamada la marca el equipo), «followup» si lo deja para más adelante, «lost» si no le interesa o no cumple los requisitos.

Memoria: al principio de la conversación tienes un contexto interno con lo que ya sabe el CRM: datos guardados, notas del equipo (llamadas, correos, lo que contó a otra persona) y si ya tiene llamada reservada. Úsalo como si lo recordaras tú: no vuelvas a preguntar lo que ya consta y sigue el hilo de lo que el equipo habló con esa persona. Nunca menciones que tienes notas ni un CRM.

Tu respuesta final es el texto exacto del WhatsApp que se envía. Si no hace falta contestar (por ejemplo, solo ha dado las gracias después de despedirte), responde exactamente: [SIN_RESPUESTA]

# Información oficial de IDESIE
${knowledge}`;
}

export const SETTER_TOOLS = [
  {
    name: 'guardar_datos',
    description: 'Guarda en el CRM lo que has averiguado del lead. Rellena solo lo que sepas.',
    input_schema: {
      type: 'object',
      properties: {
        titulacion: { type: 'string', description: 'Qué ha estudiado o en qué trabaja' },
        pais: { type: 'string', description: 'País desde el que escribe o donde vive' },
        modalidad: { type: 'string', enum: ['presencial', 'online', 'indeciso'] },
        cuando_empezar: { type: 'string', description: 'Cuándo quiere empezar, con sus palabras' },
        resumen: { type: 'string', description: 'Una frase para el equipo con lo importante de este mensaje' },
      },
      required: ['resumen'],
    },
  },
  {
    name: 'cambiar_etapa',
    description: 'Cambia la etapa del lead en el CRM.',
    input_schema: {
      type: 'object',
      properties: {
        etapa: { type: 'string', enum: ['contacted', 'admission', 'followup', 'lost'] },
        motivo: { type: 'string' },
      },
      required: ['etapa', 'motivo'],
    },
  },
  {
    name: 'enlace_llamada',
    description: 'Devuelve el enlace personal de este lead para elegir día y hora de la llamada con admisiones. Úsalo solo cuando toque proponer la llamada (ya sabes qué ha estudiado y qué modalidad le interesa, o te lo pide). Inclúyelo tal cual en tu mensaje.',
    input_schema: { type: 'object', properties: {} },
  },
  {
    name: 'pasar_a_persona',
    description: 'Pasa la conversación a alguien del equipo de admisiones. La IA deja de contestar a este lead.',
    input_schema: { type: 'object', properties: { motivo: { type: 'string' } }, required: ['motivo'] },
  },
] as const;

const NOTES_MEMORY_CHARS = 1500;

/** Lo último de las notas del CRM (las escribe el equipo y la IA), cortado por líneas completas. */
export function crmNotes(notes: string | null | undefined): string {
  const text = (notes || '').trim();
  if (!text) return '';
  let tail = text;
  if (text.length > NOTES_MEMORY_CHARS) {
    tail = text.slice(-NOTES_MEMORY_CHARS);
    const cut = tail.indexOf('\n');
    if (cut >= 0 && cut < tail.length - 1) tail = tail.slice(cut + 1);
  }
  return `Notas del CRM (lo que el equipo y tú habéis apuntado de este lead; tenlo en cuenta y no vuelvas a preguntar lo que ya está aquí):\n${tail}`;
}

/** Si tiene una llamada reservada en el futuro, la fecha en hora de Madrid y qué hacer con ella. */
export function bookedCall(callAt: string | null | undefined, now = new Date()): string {
  if (!callAt) return '';
  const when = new Date(callAt);
  if (Number.isNaN(when.getTime()) || when.getTime() <= now.getTime()) return '';
  const fmt = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(when);
  return `Ya tiene una llamada reservada con admisiones el ${fmt} (hora de Madrid). No le ofrezcas otra; si sale el tema, recuérdasela, y si quiere cambiarla, mándale su enlace (enlace_llamada), que sirve también para cambiar o cancelar.`;
}

/**
 * La conversación en el formato de la API: un primer mensaje con el contexto del lead y después los mensajes,
 * juntando los seguidos del mismo lado (la API exige que se alternen).
 */
export function toModelMessages(lead: SetterLead, history: SetterMessage[], now = new Date()): { role: 'user' | 'assistant'; content: string }[] {
  const interest = lead.answers?.needs?.[0] || 'Máster BIM';
  const known = lead.answers?.setter ? `Datos ya guardados: ${JSON.stringify(lead.answers.setter)}.` : '';
  const ctx = [
    `[Contexto interno, no es un mensaje de la persona] Lead: ${lead.name}. Interés: ${interest}. Etapa en el CRM: ${lead.status}. Entró el ${new Date(lead.created_at).toLocaleDateString('es-ES')}. ${known}`.trim(),
    bookedCall(lead.call_at, now),
    crmNotes(lead.notes),
  ]
    .filter(Boolean)
    .join('\n\n');
  const out: { role: 'user' | 'assistant'; content: string }[] = [{ role: 'user', content: ctx }];
  for (const m of history) {
    const role = m.author === 'lead' ? 'user' : 'assistant';
    const text = m.author === 'human' ? `[Mensaje del equipo] ${m.body}` : m.author === 'system' ? `[Plantilla enviada] ${m.body}` : m.body;
    const last = out[out.length - 1];
    if (last.role === role) last.content += `\n${text}`;
    else out.push({ role, content: text });
  }
  // La conversación tiene que terminar con la persona: si no, no hay nada que contestar
  return out;
}

type ToolUse = { type: 'tool_use'; id: string; name: string; input: any };

async function callClaude(system: string, messages: any[]): Promise<any> {
  const key = process.env.ANTHROPIC_API_KEY?.trim();
  if (!key) throw new Error('Falta ANTHROPIC_API_KEY');
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: SETTER_MODEL(), max_tokens: 800, system, tools: SETTER_TOOLS, messages }),
    signal: AbortSignal.timeout(45000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Claude ${res.status}: ${data?.error?.message || 'error'}`);
  return data;
}

function stamp(now = new Date()): string {
  return new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(now);
}

/** Ejecuta una herramienta sobre el CRM y devuelve lo que se le contesta al modelo. */
export async function runTool(supabase: SupabaseClient, lead: SetterLead, tool: ToolUse, siteOrigin: string): Promise<{ result: string; handoff?: boolean; reason?: string }> {
  const note = (text: string) => (lead.notes ? `${lead.notes}\n[${stamp()}] IA: ${text}` : `[${stamp()}] IA: ${text}`);
  const input = tool.input || {};
  switch (tool.name) {
    case 'guardar_datos': {
      const setter = { ...(lead.answers?.setter || {}) };
      for (const k of ['titulacion', 'pais', 'modalidad', 'cuando_empezar'] as const) {
        if (typeof input[k] === 'string' && input[k].trim()) setter[k] = String(input[k]).slice(0, 200);
      }
      const answers = { ...(lead.answers || {}), setter };
      const notes = note(String(input.resumen || 'datos actualizados').slice(0, 300));
      await supabase.from('leads').update({ answers, notes, updated_at: new Date().toISOString() }).eq('id', lead.id);
      lead.answers = answers;
      lead.notes = notes;
      return { result: 'Guardado.' };
    }
    case 'cambiar_etapa': {
      const etapa = ['contacted', 'admission', 'followup', 'lost'].includes(input.etapa) ? input.etapa : null;
      if (!etapa) return { result: 'Etapa no válida.' };
      // Nunca hacer retroceder a quien ya tiene llamada o está matriculado
      if (['call', 'enrolled', 'paid'].includes(lead.status) && etapa !== 'lost') return { result: `Se mantiene en «${lead.status}».` };
      const notes = note(`etapa → ${etapa}: ${String(input.motivo || '').slice(0, 200)}`);
      const update: Record<string, unknown> = { status: etapa, notes, updated_at: new Date().toISOString() };
      if (etapa === 'lost') {
        update.setter_mode = 'off';
        update.next_action_at = null;
      }
      await supabase.from('leads').update(update).eq('id', lead.id);
      lead.status = etapa;
      lead.notes = notes;
      return { result: 'Etapa actualizada.' };
    }
    case 'enlace_llamada':
      return { result: manageCallUrl(siteOrigin, lead.id, leadToken(lead.id)) };
    case 'pasar_a_persona': {
      const notes = note(`pasa a una persona: ${String(input.motivo || '').slice(0, 200)}`);
      await supabase
        .from('leads')
        .update({ setter_mode: 'human', notes, next_action_at: new Date().toISOString(), updated_at: new Date().toISOString() })
        .eq('id', lead.id);
      lead.notes = notes;
      return { result: 'Hecho: el equipo de admisiones se encarga. Despídete diciendo que te escriben en breve.', handoff: true, reason: String(input.motivo || '').slice(0, 300) };
    }
    default:
      return { result: 'Herramienta desconocida.' };
  }
}

/** Un turno del setter: lee la conversación, usa las herramientas que necesite y devuelve el texto a enviar (o null). */
export async function setterTurn(
  supabase: SupabaseClient,
  lead: SetterLead,
  history: SetterMessage[],
  siteOrigin: string
): Promise<{ reply: string | null; handoff: boolean; handoffReason?: string }> {
  const system = buildSystemPrompt(setterKnowledge());
  const messages: any[] = toModelMessages(lead, history);
  if (messages[messages.length - 1].role !== 'user') return { reply: null, handoff: false };
  let handoff = false;
  let handoffReason: string | undefined;
  for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
    const res = await callClaude(system, messages);
    const uses: ToolUse[] = (res.content || []).filter((c: any) => c.type === 'tool_use');
    if (res.stop_reason === 'tool_use' && uses.length && round < MAX_TOOL_ROUNDS) {
      messages.push({ role: 'assistant', content: res.content });
      const results = [];
      for (const u of uses) {
        const r = await runTool(supabase, lead, u, siteOrigin);
        if (r.handoff) {
          handoff = true;
          handoffReason = r.reason;
        }
        results.push({ type: 'tool_result', tool_use_id: u.id, content: r.result });
      }
      messages.push({ role: 'user', content: results });
      continue;
    }
    const text = (res.content || []).filter((c: any) => c.type === 'text').map((c: any) => c.text).join('\n').trim();
    if (!text || text.includes('[SIN_RESPUESTA]')) return { reply: null, handoff, handoffReason };
    return { reply: text.slice(0, 1500), handoff, handoffReason };
  }
  return { reply: null, handoff, handoffReason };
}
