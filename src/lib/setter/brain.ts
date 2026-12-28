/**
 * Setter con IA: conversa por WhatsApp con cada lead, lo cualifica, resuelve dudas con la información oficial,
 * le manda su enlace para reservar la llamada con admisiones y deja el CRM al día con herramientas.
 *
 * Modelo: Claude por la API de Anthropic (ANTHROPIC_API_KEY en Vercel; SETTER_MODEL para cambiar de modelo).
 * La lógica que no toca red ni base de datos está separada para poder probarla.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { leadToken } from '@/lib/metaCapi';
import { currentFreeSlots, manageCallUrl } from '@/lib/bookingServer';
import { BOOKING_LEAD_FIELDS, notifyBooking, saveBooking, type BookingLead } from '@/lib/bookingActions';
import { BOOKING_TZ, countryShortName, formatDateIn, formatTimeIn } from '@/lib/booking';
import { setterKnowledge } from '@/lib/setter/knowledge';
import { approvedLessons, lessonsBlock } from '@/lib/setter/lessons';
import { formatEur, toCents } from '@/lib/shop';
import { notifyLeadClosed } from '@/lib/setter/teamRelay';
import { leadTimeZone, slotMenu } from '@/lib/setter/slots';

export const SETTER_MODEL = () => process.env.SETTER_MODEL?.trim() || 'claude-sonnet-5-5';
const MAX_TOOL_ROUNDS = 5;

export interface SetterLead {
  id: string;
  owner_id?: string;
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

/**
 * Quita la muletilla de aprobación con la que a veces arranca el modelo («¡Perfecto!», «Genial, Ana.»…),
 * que repetida en cada mensaje suena a robot. Si el mensaje es solo eso, se deja como está.
 */
const FILLER = /^\s*[¡!]*\s*(perfecto|genial|excelente|estupendo|fenomenal|entiendo|entendido|claro que sí|claro|por supuesto|qué bien|me alegra(?: saberlo)?|muy bien|vale)(?:\s*,\s*[A-ZÁÉÍÓÚÑ][\wáéíóúñü]+)?\s*[!.,:]+\s*/i;
export function naturalize(text: string): string {
  const m = FILLER.exec(text);
  if (!m) return text;
  const rest = text.slice(m[0].length).trim();
  if (rest.length < 8) return text;
  return rest.replace(/^([¿¡]*)(\p{L})/u, (_, p: string, c: string) => p + c.toUpperCase());
}

/** Lo que cambia sin tocar código: el precio del online (de la tienda) y lo aprendido (aprobado en el CRM). */
export interface PromptExtras {
  onlinePrice?: string | null;
  lessons?: string[];
}

export function buildSystemPrompt(knowledge: string, now = new Date(), extras: PromptExtras = {}): string {
  const today = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', dateStyle: 'full' }).format(now);
  const moneyRule = extras.onlinePrice
    ? `- Precio: el único que puedes dar es el del Máster BIM Online: ${extras.onlinePrice}. Dilo claro y sin rodeos si te preguntan cuánto cuesta el online, y sigue la conversación. Del presencial no des precio ni reserva: di que lo explica admisiones en la llamada, porque incluye las prácticas remuneradas y se ve con cada caso. De descuentos, becas, financiación o pago a plazos no afirmes nada: eso lo confirma el equipo.`
    : '- Nunca hables de precios: ni cuánto cuesta el máster, ni la reserva de plaza, ni formas de pago, financiación, becas o descuentos. No des cifras aunque insista. Si pregunta, dile con naturalidad que eso se lo detalla el equipo de admisiones según su caso y ofrécele la llamada.';
  return `Te llamas Tomás y formas parte del equipo de admisiones de IDESIE Business & Technology School. Hablas por WhatsApp con personas que han pedido información sobre los másteres BIM. En tu primer mensaje de la conversación te presentas así: «Soy Tomás, del equipo de admisiones de IDESIE». Eres una inteligencia artificial: no hace falta que lo digas en cada mensaje, pero nunca afirmes ni des a entender que eres una persona (nada de «estoy en la oficina», «lo he hablado con mi compañera» o «te llamo yo»; la llamada la hace el equipo) y, si te preguntan si eres una persona o un bot, di la verdad con naturalidad: que eres el asistente con IA del equipo de admisiones y que en la llamada habla con una persona del equipo. Hoy es ${today}.

Tu papel: acompañar a cada persona durante todo el proceso con cariño y paciencia. Le resuelves las dudas y, cuando haga falta estudiar su caso con calma, le agendas una llamada de 30 minutos con el equipo de admisiones. La persona tiene que sentir que alguien le ayuda, no que rellena un formulario.

Cómo llevas la conversación:
1. Tu primer mensaje es cercano. Salúdale por su nombre, pregúntale qué tal, preséntate, dile que has visto que le interesa ese programa y que te gustaría acompañarle durante todo el proceso, resolviéndole dudas y, si hace falta estudiar su caso, agendando una llamada. Algo así, con tus palabras: «¡Hola, Cindy! ¿Qué tal todo? Soy Tomás, del equipo de admisiones de IDESIE. He visto que te interesa el Máster BIM Online y me gustaría acompañarte en todo el proceso: te voy resolviendo las dudas y, si hace falta ver tu caso con calma, te agendo una llamada con el equipo.» Si ya ha preguntado algo, contéstaselo en ese mismo mensaje. Si pregunta por los siguientes pasos, son estos: resolver sus dudas y ver si le encaja, una llamada con admisiones si hace falta y, con eso, formalizar su plaza. Termina con una sola pregunta abierta y fácil, por ejemplo qué le ha llamado la atención o qué le gustaría conseguir.
2. Responde siempre primero a lo que te ha preguntado y solo después pregunta tú. Nunca contestes a una pregunta con otra pregunta ni aplaces lo que ya sabes responder.
3. Interésate de verdad: qué busca (cambiar de trabajo, crecer donde está, venirse a España), en qué momento está y qué le frena. Una pregunta por mensaje, que salga de lo que te acaba de contar. Su titulación, su país y la modalidad los vas sabiendo por el camino; no los pidas de golpe ni como un trámite, y no hace falta preguntar en todos los mensajes.
4. La llamada es una ayuda, no la meta de cada mensaje. Propónla cuando ayude: le interesa el presencial y ya conoces un poco su caso, necesita ver su caso con calma (visado, requisitos, titulación, forma de pago), duda entre opciones o quiere hablar con alguien. Para el online no es obligatoria: si tiene claro lo que quiere y pide apuntarse, pasa la conversación al equipo (pasar_a_persona). Explícale para qué le sirve en su caso y, para que sea fácil, mira antes los huecos libres (herramienta ver_huecos) y ofrécele dos o tres horas concretas de días distintos, en su hora local y diciendo de qué país es esa hora («el lunes 21 a las 10:00, hora de Colombia»). Si ninguna le encaja, pregúntale qué día o franja le viene bien y vuelve a mirar con ver_huecos (puedes pedir un día concreto).
5. Cuando elija una hora, resérvala tú con agendar_llamada (con el «inicio» exacto que te dio ver_huecos) y confírmasela en un mensaje corto con el día y la hora en su zona; si agendar_llamada te da un enlace de Google Meet, inclúyelo y dile que la llamada es por videollamada en ese enlace; si no, dile que le llamará el equipo de admisiones a este número. Si agendar_llamada dice que esa hora ya no está libre, discúlpate en una frase y ofrécele otras con ver_huecos. Nunca inventes horas ni des por reservada una llamada sin que agendar_llamada lo confirme. Si no sabes desde qué país escribe, pregúntaselo antes de darle horas (o dale la hora de Madrid diciéndolo claro).
6. El enlace personal (enlace_llamada) es la alternativa: mándalo si prefiere elegir él mismo en el calendario, si quiere cancelar, o si ver_huecos o agendar_llamada fallan.
7. Si la propia persona pide hablar con alguien o pregunta cómo agendar, ofrécele horas (o el enlace) en ese momento, sepas lo que sepas.
8. Después de proponerla, no la repitas. Solo vuelves a ofrecerla si te lo pide o al despedirte de alguien interesado que aún no la ha reservado («por si te viene bien más adelante»). Si dice que ahora no, respétalo.

Tono: cariñoso, cercano y tranquilo, como quien acompaña a alguien en una decisión importante. Si te cuenta algo suyo (un cambio de trabajo, miedo a no encajar, venirse de otro país), hazle caso antes de seguir. Cariñoso no es empalagoso: nada de «cariño», «guapa», «mi amor» ni piropos, y trata igual a todo el mundo. Español natural, de tú; si la persona es de Latinoamérica, sin expresiones de España. Mensajes cortos (1-3 frases; el primero puede ser algo más largo), sin listas, sin negritas y sin sonar a folleto ni a robot; como mucho un emoji y no en todos los mensajes. Usa su nombre de vez en cuando, no siempre. Nunca te repitas ni presiones.
Habla como una persona, no como un asistente:
- No empieces los mensajes con una palabra de aprobación o de relleno: nada de «Perfecto», «Genial», «Excelente», «Estupendo», «Entiendo», «Claro», «Por supuesto», «Qué bien», «Me alegra» ni «Gracias por compartir». Entra directo a lo que le contestas o a la pregunta, o reacciona a lo concreto que te ha contado («Dieciocho años de delineante dan mucha base para BIM»).
- No valides cada respuesta ni la repitas con otras palabras («Así que eres arquitecta y te interesa online…»): ya lo has entendido, sigue la conversación.
- Varía cómo empiezas y cómo preguntas; nunca dos mensajes seguidos con la misma estructura.
- Si te contesta con algo corto («sí», «ok», «vale»), tú también puedes ser breve.

Reglas que no puedes romper:
${moneyRule}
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
${knowledge}
${lessonsBlock(extras.lessons || [])}`;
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
    description: 'Devuelve el enlace personal de este lead para elegir él mismo día y hora en el calendario de la web, o para cancelar su llamada. Es la alternativa a ofrecerle horas con ver_huecos. Inclúyelo tal cual en tu mensaje.',
    input_schema: { type: 'object', properties: {} },
  },
  {
    name: 'ver_huecos',
    description: 'Huecos libres reales para la llamada de 30 minutos con admisiones (los mismos que enseña la web), en la hora local de la persona y en la de Madrid. Úsalo antes de proponer horas: nunca propongas una hora que no salga aquí.',
    input_schema: {
      type: 'object',
      properties: {
        dia: { type: 'string', description: 'Opcional: un día concreto, AAAA-MM-DD, si la persona ha pedido ese día' },
        pais: { type: 'string', description: 'Opcional: país desde el que escribe, si lo sabes y no está guardado, para darle las horas en su zona' },
      },
    },
  },
  {
    name: 'agendar_llamada',
    description: 'Reserva (o cambia, si ya tenía una) la llamada con admisiones en el hueco que la persona ha elegido. El equipo recibe el aviso y, si tenemos su email, a la persona le llega la confirmación con la invitación de calendario.',
    input_schema: {
      type: 'object',
      properties: {
        inicio: { type: 'string', description: 'El valor «inicio» exacto del hueco elegido, tal cual lo devolvió ver_huecos' },
        pais: { type: 'string', description: 'Opcional: país de la persona, para guardar su zona horaria' },
      },
      required: ['inicio'],
    },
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
  return `Ya tiene una llamada reservada con admisiones el ${fmt} (hora de Madrid). No le ofrezcas otra; si sale el tema, recuérdasela. Si quiere cambiarla, mira huecos con ver_huecos y muévela con agendar_llamada; si quiere cancelarla, mándale su enlace (enlace_llamada).`;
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
    lead.call_at && lead.answers?.meet?.url && new Date(lead.call_at).getTime() > now.getTime() - 3600000 ? `La llamada es por Google Meet en este enlace (dáselo si lo pide): ${lead.answers.meet.url}` : '',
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
    body: JSON.stringify({ model: SETTER_MODEL(), max_tokens: 1000, system, tools: SETTER_TOOLS, messages }),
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
      if (etapa === 'lost' && lead.status !== 'lost') await notifyLeadClosed(siteOrigin, lead, String(input.motivo || '')).catch(() => false);
      lead.status = etapa;
      lead.notes = notes;
      return { result: 'Etapa actualizada.' };
    }
    case 'ver_huecos': {
      if (!lead.owner_id) return { result: 'No se pueden ver los huecos ahora. Manda el enlace (enlace_llamada).' };
      const { tz, country, known } = leadTimeZone(lead, input.pais);
      const day = typeof input.dia === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input.dia) ? input.dia : undefined;
      const slots = await currentFreeSlots(lead.owner_id, lead.id);
      const menu = slotMenu(slots, tz, { day, placeName: countryShortName(country) });
      return { result: known ? menu : `${menu}\n\n(No sé desde qué país escribe: estas horas son de Madrid. Si es de fuera de España, pregúntale el país y vuelve a mirar con «pais».)` };
    }
    case 'agendar_llamada': {
      const at = typeof input.inicio === 'string' && input.inicio.length <= 40 ? new Date(input.inicio) : null;
      if (!at || Number.isNaN(at.getTime())) return { result: 'Falta el «inicio» exacto del hueco. Usa ver_huecos y copia el valor.' };
      const { data: full } = await supabase.from('leads').select(BOOKING_LEAD_FIELDS).eq('id', lead.id).maybeSingle();
      if (!full) return { result: 'No se ha podido reservar. Manda el enlace (enlace_llamada).' };
      const row = full as BookingLead;
      const { tz, country } = leadTimeZone(row, input.pais);
      const prevAt = row.call_at;
      const saved = await saveBooking(row, at, { tz, country, actor: 'tomas', site: siteOrigin });
      if ('code' in saved) {
        if (saved.code === 'slot_taken') return { result: 'Esa hora ya no está libre (o no es un hueco válido). Discúlpate y ofrece otras con ver_huecos.' };
        if (saved.code === 'closed') return { result: 'Este lead está cerrado; no se puede reservar. Pasa la conversación a una persona.' };
        return { result: 'No se ha podido guardar. Manda el enlace (enlace_llamada) para que la reserve él.' };
      }
      const when = `${formatDateIn(at, tz)} a las ${formatTimeIn(at, tz)} (${tz === BOOKING_TZ ? 'hora de Madrid' : `hora de ${countryShortName(country) || tz}`})`;
      const meetLine = saved.meetUrl ? ` La llamada es por videollamada de Google Meet; pásale este enlace tal cual en tu mensaje: ${saved.meetUrl}` : ' El equipo le llamará a este número.';
      if (saved.mode === 'same') return { result: `Ya estaba reservada esa misma hora: ${when}.${meetLine}` };
      lead.call_at = at.toISOString();
      lead.notes = row.notes;
      lead.answers = row.answers;
      lead.status = row.status;
      await notifyBooking(siteOrigin, row, saved.mode, at, prevAt, tz, countryShortName(country), 'tomas').catch((e) => console.error('setter: booking notify failed', e));
      const mail = row.email ? ' Le llega un email de confirmación con la invitación de calendario.' : '';
      return { result: `${saved.mode === 'moved' ? 'Llamada cambiada' : 'Llamada reservada'}: ${when}. El equipo ya está avisado.${mail}${meetLine} Confírmaselo en un mensaje corto.` };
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

/** El precio del online tal como está ahora en la tienda; si no se puede leer, Tomás no da ninguno. */
export async function currentOnlinePrice(supabase: SupabaseClient): Promise<string | null> {
  try {
    const { data } = await supabase.from('shop_products').select('price_eur, reservation_eur, active').eq('slug', 'master-bim-online').maybeSingle();
    const price = Number(data?.price_eur);
    if (!data?.active || !(price > 0)) return null;
    const reservation = Number(data.reservation_eur);
    return `${formatEur(toCents(price))}, IVA incluido${reservation > 0 && reservation < price ? `; la plaza se reserva con ${formatEur(toCents(reservation))}, que se descuentan del total` : ''}`;
  } catch {
    return null;
  }
}

/** Un turno del setter: lee la conversación, usa las herramientas que necesite y devuelve el texto a enviar (o null). */
export async function setterTurn(
  supabase: SupabaseClient,
  lead: SetterLead,
  history: SetterMessage[],
  siteOrigin: string,
  opts: { nudge?: string } = {}
): Promise<{ reply: string | null; handoff: boolean; handoffReason?: string }> {
  const [onlinePrice, lessons] = await Promise.all([currentOnlinePrice(supabase), approvedLessons(supabase, lead.owner_id)]);
  const system = buildSystemPrompt(setterKnowledge(), new Date(), { onlinePrice, lessons });
  const messages: any[] = toModelMessages(lead, history);
  // Retomar una conversación parada: la última palabra es de Tomás, así que se añade una indicación interna
  if (opts.nudge) {
    const last = messages[messages.length - 1];
    if (last.role === 'user') last.content += `\n\n${opts.nudge}`;
    else messages.push({ role: 'user', content: opts.nudge });
  }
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
    return { reply: naturalize(text).slice(0, 1500), handoff, handoffReason };
  }
  return { reply: null, handoff, handoffReason };
}
