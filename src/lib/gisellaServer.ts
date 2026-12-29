import Anthropic from '@anthropic-ai/sdk';
import { betaTool } from '@anthropic-ai/sdk/helpers/beta/json-schema';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { listAdmissions } from '@/lib/admissionsServer';
import { PIPELINE, type LeadStatus } from '@/lib/admissions';
import { callDayKey, formatCallDate, formatCallTime, todayInBookingTz } from '@/lib/booking';
import { callsToLog } from '@/lib/callLog';
import { PROPOSED_ACTIONS, actionLabel, gisellaPrompt, type ChatTurn, type GisellaCard, type ProposedAction } from '@/lib/gisella';
import { listPlans } from '@/lib/installmentsServer';
import { phoneCountry } from '@/lib/leadActions';
import { loadLeadsWithChat } from '@/lib/leadsServer';
import type { GisellaSettings } from '@/lib/gisellaSettings';
import { loadGisella } from '@/lib/gisellaSettingsServer';
import { SETTER_MODEL, buildSystemPrompt, currentOnlinePrice, naturalize } from '@/lib/setter/brain';
import { approvedLessons } from '@/lib/setter/lessons';
import { setterKnowledge } from '@/lib/setter/knowledge';
import { studentCards, type AdmissionRow, type PlanLite } from '@/lib/studentCards';
import { dueToday, handoffs } from '@/lib/todayWork';

const MODEL = () => process.env.GISELLA_MODEL?.trim() || 'claude-opus-5-6';
const STAGE: Record<string, string> = { ...Object.fromEntries(PIPELINE.map((p) => [p.status, p.label])), lost: 'Descartado' };
const when = (iso: string | null | undefined) => (iso ? `${formatCallDate(iso)}, ${formatCallTime(iso)}` : null);
const norm = (s: unknown) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const interest = (l: any) => l.answers?.needs?.filter(Boolean).join(', ') || null;

const brief = (l: any) => ({
  id: l.id, nombre: l.name, etapa: STAGE[l.status] || l.status, interes: interest(l), pais: phoneCountry(l.phone)?.name ?? null, entro: when(l.created_at),
  llamada: when(l.call_at), proximo_contacto: when(l.next_action_at), intentos: l.contact_attempts || 0,
  ultimo_mensaje: l.wa_last ? `${l.wa_last.direction === 'in' ? 'Suyo' : 'Nuestro'} (${when(l.wa_last.created_at)}): ${l.wa_last.body}` : null,
});

export class GisellaError extends Error {}

/** Una respuesta de Gisella: texto y tarjetas para confirmar. Las herramientas solo leen, y solo datos de esta cuenta. */
export async function askGisella(ownerId: string, turns: ChatTurn[], opts: { site: string; focusId?: string | null; now?: number }): Promise<{ text: string; cards: GisellaCard[] }> {
  if (!process.env.ANTHROPIC_API_KEY?.trim()) throw new GisellaError('Falta la clave de la IA en Vercel (ANTHROPIC_API_KEY).');
  await loadGisella(ownerId);
  const now = opts.now ?? Date.now();
  const cards: GisellaCard[] = [];
  let cache: Promise<any[]> | null = null;
  const leads = () => (cache ??= loadLeadsWithChat(ownerId));
  const find = async (id: unknown) => {
    const l = (await leads()).find((x) => x.id === id);
    if (!l) throw new Error('No hay nadie con ese id. Búscalo antes con buscar_personas.');
    return l;
  };
  const out = (v: unknown) => JSON.stringify(v);

  const tools = [
    betaTool({
      name: 'resumen_del_dia',
      description: 'Qué hay que hacer hoy: quién espera respuesta por WhatsApp, llamadas de hoy, llamadas pasadas sin apuntar cómo fueron y leads por contactar, ordenados por urgencia. Úsala para «¿por dónde empiezo?» o «resúmeme el día».',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false } as const,
      run: async () => {
        const all = await leads();
        const today = todayInBookingTz(new Date(now));
        const due = dueToday(all, new Date(now));
        return out({
          esperan_respuesta: handoffs(all, new Date(now)).slice(0, 15).map(brief),
          llamadas_de_hoy: all.filter((l) => l.call_at && l.status !== 'lost' && callDayKey(l.call_at) === today).map(brief),
          llamadas_sin_apuntar: callsToLog(all, now).slice(0, 15).map(brief),
          por_contactar: { total: due.length, primeros: due.slice(0, 15).map(brief) },
        });
      },
    }),
    betaTool({
      name: 'buscar_personas',
      description: 'Busca leads por nombre, teléfono, email, interés o texto de sus notas, y por etapa. Devuelve el total y hasta 15 personas con su id, las más recientes primero.',
      inputSchema: {
        type: 'object',
        properties: { texto: { type: 'string', description: 'Lo que se busca; vacío para no filtrar por texto' }, etapa: { type: 'string', enum: [...PIPELINE.map((p) => p.status), 'lost'], description: 'new nuevo, contacted contactado, call llamada, admission admisión, followup lo está pensando, enrolled matriculado, paid pagado, lost descartado' } },
        additionalProperties: false,
      } as const,
      run: async (input) => {
        const q = norm(input.texto).trim();
        const hits = (await leads()).filter((l) => (!input.etapa || l.status === (input.etapa as LeadStatus)) && (!q || [l.name, l.email, l.phone, l.notes, l.message, interest(l)].some((v) => norm(v).includes(q))));
        return out({ total: hits.length, personas: hits.slice(0, 15).map(brief) });
      },
    }),
    betaTool({
      name: 'ver_persona',
      description: 'Todo lo de una persona: datos, respuestas del formulario, notas del equipo y sus últimos mensajes de WhatsApp. Úsala antes de resumirla o de escribirle.',
      inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'], additionalProperties: false } as const,
      run: async (input) => {
        const l = await find(input.id);
        const { data } = await supabaseAdmin.from('wa_messages').select('direction, author, body, created_at').eq('owner_id', ownerId).eq('lead_id', l.id).order('created_at', { ascending: false }).limit(25);
        const { meet: _meet, call_reminder: _r, ...answers } = l.answers || {};
        return out({ ...brief(l), telefono: l.phone, email: l.email, respuestas: answers, mensaje_del_formulario: l.message || null, notas: String(l.notes || '').slice(-3000) || null, conversacion: (data || []).reverse().map((m) => `${m.direction === 'in' ? l.name : 'IDESIE'} (${when(m.created_at)}): ${String(m.body).slice(0, 500)}`) });
      },
    }),
    betaTool({
      name: 'ver_alumnos',
      description: 'Alumnos en admisión o ya admitidos: en qué paso están (documentos, admisión, pago, campus), qué falta y de quién es el turno.',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false } as const,
      run: async () => {
        const [a, p] = await Promise.all([listAdmissions(ownerId), listPlans(ownerId, opts.site)]);
        const list = studentCards(a.applications as AdmissionRow[], p.plans as unknown as PlanLite[]);
        return out({ total: list.length, alumnos: list.slice(0, 40).map((c) => ({ nombre: c.name, modalidad: c.modality, pasos: c.steps.map((s) => `${s.label}: ${s.state === 'done' ? 'hecho' : s.state === 'now' ? 'en curso' : 'pendiente'}`), ahora: c.next, turno: c.turn === 'team' ? 'del equipo' : c.turn === 'student' ? 'del alumno' : 'nadie' })) });
      },
    }),
    betaTool({
      name: 'preparar_mensaje',
      description: 'Deja escrito un WhatsApp para una persona. El equipo lo ve en una tarjeta, lo puede cambiar y lo envía. No se envía solo.',
      inputSchema: { type: 'object', properties: { id: { type: 'string' }, texto: { type: 'string', description: 'El mensaje completo, listo para enviar' } }, required: ['id', 'texto'], additionalProperties: false } as const,
      run: async (input) => {
        const l = await find(input.id);
        const text = String(input.texto || '').trim().slice(0, 1500);
        if (!text) throw new Error('Falta el texto del mensaje.');
        cards.push({ kind: 'message', leadId: l.id, name: l.name, phone: l.phone, text });
        return l.phone ? 'Tarjeta preparada. El equipo la verá debajo de tu respuesta.' : 'Tarjeta preparada, pero esta persona no tiene teléfono: díselo al equipo.';
      },
    }),
    betaTool({
      name: 'proponer_cambio',
      description: 'Propone un cambio en la ficha de un lead para que el equipo lo confirme: interested (pasa a admisión), no_answer (no contesta), whatsapp (ya se le ha escrito), snooze (volver a contactar en N días), not_fit (descartar). Úsala solo cuando el equipo pida o cuente algo que lo justifique.',
      inputSchema: { type: 'object', properties: { id: { type: 'string' }, accion: { type: 'string', enum: [...PROPOSED_ACTIONS] }, dias: { type: 'integer', description: 'Solo para snooze: de 1 a 60' }, detalle: { type: 'string', description: 'Motivo o nota breve, si lo hay' } }, required: ['id', 'accion'], additionalProperties: false } as const,
      run: async (input) => {
        const l = await find(input.id);
        const action = input.accion as ProposedAction;
        if (!PROPOSED_ACTIONS.includes(action)) throw new Error('Ese cambio no existe.');
        const days = action === 'snooze' ? Math.min(60, Math.max(1, Math.round(Number(input.dias) || 3))) : undefined;
        cards.push({ kind: 'action', leadId: l.id, name: l.name, action, label: actionLabel(action, days), days, detail: input.detalle ? String(input.detalle).slice(0, 300) : undefined });
        return 'Propuesta mostrada, pendiente de que el equipo la confirme.';
      },
    }),
  ];

  const [price, focus] = await Promise.all([currentOnlinePrice(supabaseAdmin), opts.focusId ? leads().then((all) => all.find((l) => l.id === opts.focusId) ?? null) : null]);
  const messages: Anthropic.Beta.Messages.BetaMessageParam[] = turns.map((t) => ({ role: t.role, content: t.text }));
  // Lo que cambia en cada pregunta va aquí y no en las instrucciones, para que estas se reutilicen de la caché
  const context = [`Ahora es ${new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', dateStyle: 'full', timeStyle: 'short' }).format(new Date(now))} en Madrid.`];
  if (focus) context.push(`El equipo tiene abierta la ficha con id ${focus.id}. Si dice «esta persona», «él» o «ella», es esa.`);
  messages[messages.length - 1] = { role: 'user', content: [{ type: 'text', text: `<contexto_del_crm>${context.join(' ')}</contexto_del_crm>` }, { type: 'text', text: turns[turns.length - 1].text }] };

  const client = new Anthropic({ timeout: 50_000, maxRetries: 1 });
  try {
    const final = await client.beta.messages.toolRunner({
      model: MODEL(),
      max_tokens: 8000,
      max_iterations: 7,
      output_config: { effort: 'low' },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: [{ type: 'text', text: gisellaPrompt(setterKnowledge(), price), cache_control: { type: 'ephemeral' } }],
      tools,
      messages,
    });
    if (final.stop_reason === 'refusal') throw new GisellaError('No puedo ayudarte con eso. Prueba a pedirlo de otra forma.');
    const text = final.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('\n').trim();
    if (!text && !cards.length) throw new GisellaError('No me ha dado tiempo a terminarlo. Pídemelo por partes.');
    return { text, cards };
  } catch (e) {
    if (e instanceof GisellaError) throw e;
    if (e instanceof Anthropic.AuthenticationError) throw new GisellaError('La clave de la IA no es válida. Hay que revisarla en Vercel (ANTHROPIC_API_KEY).');
    if (e instanceof Anthropic.RateLimitError) throw new GisellaError('Hay muchas consultas a la vez. Espera un minuto.');
    if (e instanceof Anthropic.APIConnectionError) throw new GisellaError('He tardado demasiado. Prueba otra vez.');
    if (e instanceof Anthropic.APIError) console.error('Gisella:', e.status, e.message);
    throw e;
  }
}

/** Cómo contestaría a un lead con unos ajustes, estén guardados o no. Sin herramientas: ni envía, ni reserva, ni toca el CRM. */
export async function tryGisella(ownerId: string, turns: ChatTurn[], s: GisellaSettings, site: string): Promise<string> {
  if (!process.env.ANTHROPIC_API_KEY?.trim()) throw new GisellaError('Falta la clave de la IA en Vercel (ANTHROPIC_API_KEY).');
  const [price, lessons] = await Promise.all([currentOnlinePrice(supabaseAdmin), approvedLessons(supabaseAdmin, ownerId)]);
  const system = `${buildSystemPrompt(setterKnowledge(), new Date(), { onlinePrice: s.givePrice ? price : null, lessons, site, notes: s.notes, avoid: s.avoid })}

# Prueba del equipo
Esto es una prueba y ahora no tienes herramientas. Contesta igual que lo harías. Si necesitaras mirar huecos, reservar o pasar la conversación, escribe al final entre corchetes qué harías, por ejemplo: [Miraría los huecos libres].`;
  const client = new Anthropic({ timeout: 50_000, maxRetries: 1 });
  const res = await client.messages.create({ model: SETTER_MODEL(), max_tokens: 4000, system, messages: turns.map((t) => ({ role: t.role, content: t.text })) });
  if (res.stop_reason === 'refusal') throw new GisellaError('No ha querido contestar a ese mensaje.');
  const text = res.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('\n').trim();
  if (!text) throw new GisellaError('No ha contestado nada. Prueba con otro mensaje.');
  return text.includes('[SIN_RESPUESTA]') ? '[No contestaría a este mensaje]' : naturalize(text);
}
