import Anthropic from '@anthropic-ai/sdk';
import { betaTool } from '@anthropic-ai/sdk/helpers/beta/json-schema';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { listAdmissions } from '@/lib/admissionsServer';
import { PIPELINE, type LeadStatus } from '@/lib/admissions';
import { BOOKING_TZ, callDayKey, countryShortName, formatCallDate, formatCallTime, formatTimeIn, todayInBookingTz } from '@/lib/booking';
import { currentFreeSlots, manageCallUrl } from '@/lib/bookingServer';
import { calendlyOn } from '@/lib/calendly';
import { leadToken } from '@/lib/metaCapi';
import { callsToLog } from '@/lib/callLog';
import { LEAD_CHANGES, changeLabel, gisellaPrompt, type ChatTurn, type GisellaCard, type LeadChange } from '@/lib/gisella';
import { changeLead } from '@/lib/gisellaActions';
import { listPlans } from '@/lib/installmentsServer';
import { phoneCountry } from '@/lib/leadActions';
import { loadLeadsWithChat } from '@/lib/leadsServer';
import type { GisellaSettings } from '@/lib/gisellaSettings';
import { loadGisella } from '@/lib/gisellaSettingsServer';
import { SETTER_MODEL, buildSystemPrompt, currentOnlinePrice, naturalize, toModelMessages, type SetterMessage } from '@/lib/setter/brain';
import { approvedLessons } from '@/lib/setter/lessons';
import { setterKnowledge } from '@/lib/setter/knowledge';
import { studentCards, type AdmissionRow, type PlanLite } from '@/lib/studentCards';
import { addPrefix, lacksPrefix, phoneCountryByName, phoneProblem, splitPhone } from '@/lib/phoneCountries';
import { countryFromText, leadTimeZone, slotMenu } from '@/lib/setter/slots';
import { PROGRAMS, cleanDocChoices, reqsFor, validateApplicationForm } from '@/lib/students';
import { loadAllRequirements, setDocsForApplication } from '@/lib/studentsServer';
import { KIND_LABEL, type LeadKind, type OutboxItem } from '@/lib/outbox';
import { leadMessages, listOutbox } from '@/lib/outboxServer';
import { libraryByName } from '@/lib/waLibrary';
import { fillTemplate, matchTemplates, type WaTemplate } from '@/lib/waTemplates';
import { loadTemplates } from '@/lib/waTemplatesServer';
import { dueToday, handoffs } from '@/lib/todayWork';

const SEND: Record<string, LeadKind> = { recordatorio: 'reminder', seguimiento: 'followup', primer_mensaje: 'first', no_contesto: 'missed', libre: 'free' };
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

/**
 * Una respuesta de Gisella: texto y tarjetas. Solo con datos de esta cuenta. Lo que se puede deshacer lo guarda al momento;
 * lo que sale hacia fuera (mensajes, reservas, invitaciones) lo confirma una persona en su tarjeta.
 */
export async function askGisella(ownerId: string, turns: ChatTurn[], opts: { site: string; focusId?: string | null; now?: number; canWrite?: boolean }): Promise<{ text: string; cards: GisellaCard[] }> {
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
  const roomForSend = () => {
    if (cards.filter((c) => c.kind === 'send').length >= 10) throw new Error('Ya hay 10 mensajes preparados. Que el equipo envíe estos y siga después; el resto está en «Mensajes por enviar».');
  };
  /** La plantilla que dicen y el mensaje de esa persona que le corresponde, con sus datos ya puestos. */
  const pickTemplate = async (l: any, said: string): Promise<{ t: WaTemplate; item: OutboxItem; templates: WaTemplate[] }> => {
    const [{ templates, error }, items] = await Promise.all([loadTemplates(), leadMessages(ownerId, l.id, now)]);
    const hits = matchTemplates(templates, String(said || ''));
    const names = (hits.length ? hits : templates).map((t) => `«${t.name}»`).join(', ') || 'ninguna';
    if (hits.length !== 1) throw new Error(`${hits.length ? 'Hay varias que encajan' : `No hay ninguna plantilla aprobada que se llame así${error ? ` (Meta no deja leer la lista: ${error})` : ''}. Hay`}: ${names}. Si no queda claro cuál quieren, pregunta.`);
    const t = hits[0];
    const usual = items?.find((i) => i.kind !== 'free' && i.template?.suggested === t.name) ?? (/record|remind|llamada_(hoy|video)/i.test(t.name) ? items?.find((i) => i.kind === 'reminder') : undefined) ?? items?.find((i) => i.kind === 'free');
    if (!usual) throw new Error('No se encuentra a esta persona.');
    return { t, item: usual, templates };
  };

  const tools = [
    betaTool({
      name: 'resumen_del_dia',
      description: 'Qué hay que hacer hoy: quién espera respuesta por WhatsApp, llamadas de hoy, llamadas pasadas sin apuntar cómo fueron, mensajes preparados por enviar y leads por contactar, ordenados por urgencia. Úsala para «¿por dónde empiezo?» o «resúmeme el día».',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false } as const,
      run: async () => {
        const all = await leads();
        const today = todayInBookingTz(new Date(now));
        const due = dueToday(all, new Date(now));
        const box = await listOutbox(ownerId, opts.site, now).then((o) => o.items, () => []);
        return out({
          esperan_respuesta: handoffs(all, new Date(now)).slice(0, 15).map(brief),
          llamadas_de_hoy: all.filter((l) => l.call_at && l.status !== 'lost' && callDayKey(l.call_at) === today).map(brief),
          llamadas_sin_apuntar: callsToLog(all, now).slice(0, 15).map(brief),
          mensajes_por_enviar: { total: box.length, primeros: box.slice(0, 15).map((i) => ({ id_lead: i.leadId, nombre: i.name, tipo: KIND_LABEL[i.kind], motivo: i.why })) },
          por_contactar: { total: due.length, primeros: due.slice(0, 15).map(brief) },
        });
      },
    }),
    betaTool({
      name: 'buscar_personas',
      description: 'Busca leads por nombre, teléfono, email, interés o texto de sus notas, y por etapa. Devuelve el total y hasta 15 personas con su id, las más recientes primero.',
      inputSchema: {
        type: 'object',
        properties: { texto: { type: 'string', description: 'Lo que se busca; vacío para no filtrar por texto' }, etapa: { type: 'string', enum: [...PIPELINE.map((p) => p.status), 'lost'], description: 'new nuevo, contacted contactado, call llamada, admission admisión, followup lo está pensando, enrolled matriculado, paid pagado, lost descartado' }, sin_prefijo: { type: 'boolean', description: 'true: solo quien tiene el teléfono sin prefijo de país (hasta 30)' } },
        additionalProperties: false,
      } as const,
      run: async (input) => {
        const q = norm(input.texto).trim();
        const hits = (await leads()).filter((l) => (!input.sin_prefijo || lacksPrefix(l.phone)) && (!input.etapa || l.status === (input.etapa as LeadStatus)) && (!q || [l.name, l.email, l.phone, l.notes, l.message, interest(l)].some((v) => norm(v).includes(q))));
        return out({ total: hits.length, personas: hits.slice(0, input.sin_prefijo ? 30 : 15).map((l) => (input.sin_prefijo ? { ...brief(l), telefono: l.phone } : brief(l))) });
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
        const [a, p, reqs, { data: chosen }] = await Promise.all([listAdmissions(ownerId), listPlans(ownerId, opts.site), loadAllRequirements(ownerId), supabaseAdmin.from('student_applications').select('id, program, doc_ids, required_ids').eq('owner_id', ownerId).limit(500)]);
        const docsOf = (id?: string) => { const x = (chosen || []).find((y: any) => y.id === id); return x ? reqsFor(reqs, x as any).map((d) => `${d.label} (${d.required ? 'obligatorio' : 'opcional'})`) : []; };
        const list = studentCards(a.applications as AdmissionRow[], p.plans as unknown as PlanLite[]);
        return out({ total: list.length, alumnos: list.slice(0, 40).map((c) => ({ solicitud: c.app?.id ?? null, nombre: c.name, documentos: docsOf(c.app?.id), modalidad: c.modality, pasos: c.steps.map((s) => `${s.label}: ${s.state === 'done' ? 'hecho' : s.state === 'now' ? 'en curso' : 'pendiente'}`), ahora: c.next, turno: c.turn === 'team' ? 'del equipo' : c.turn === 'student' ? 'del alumno' : 'nadie' })) });
      },
    }),
    betaTool({
      name: 'ver_plantillas',
      description: 'Las plantillas de WhatsApp aprobadas en Meta: nombre, texto y los huecos que hay que rellenar.',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false } as const,
      run: async () => {
        const { templates, error } = await loadTemplates();
        return out({ ...(error ? { aviso: `No se ha podido leer la lista de Meta (${error}). Estas son las que hay puestas en los ajustes.` } : {}), plantillas: templates.map((t) => ({ nombre: t.name, cuando: libraryByName(t.name)?.when, texto: t.body || 'no se puede leer', huecos: t.vars, enlace_variable: !!t.link })) });
      },
    }),
    ...(opts.canWrite === false ? [] : [
    betaTool({
      name: 'preparar_plantilla',
      description: 'Deja una plantilla de WhatsApp aprobada elegida y rellena para una persona, con el botón de enviar. Úsala siempre que digan que mandes, envíes o prepares una plantilla concreta. No hace falta mirar antes ver_plantillas si ya dicen cuál es: el nombre puede ser aproximado. El nombre de la persona y, en los recordatorios, el día y la hora se rellenan solos; en «datos» van los huecos por orden solo si hay que poner otra cosa. Para varias personas, una vez por cada una (hasta 10).',
      inputSchema: { type: 'object', properties: { id: { type: 'string' }, plantilla: { type: 'string' }, datos: { type: 'array', items: { type: 'string' }, maxItems: 10, description: 'Un valor por hueco, en orden. Vacío (\"\") para dejar el automático' } }, required: ['id', 'plantilla'], additionalProperties: false } as const,
      run: async (input) => {
        const l = await find(input.id);
        roomForSend();
        const { t, item, templates } = await pickTemplate(l, input.plantilla);
        if (!item.template) throw new Error(`No se le puede mandar una plantilla a ${l.name}: ${l.phone ? 'su teléfono no tiene prefijo de país' : 'no tenemos su teléfono'} o WhatsApp no está conectado.`);
        if (t.link?.url.includes('meet.google.com') && !item.template.meetCode) throw new Error(`«${t.name}» lleva el botón de la videollamada y ${l.name} no tiene ninguna. Usa otra.`);
        const manage = !!t.link && /\/llamada\/\{\{/.test(t.link.url);
        if (manage && !item.template.manage) throw new Error(`«${t.name}» lleva el botón de cambiar la llamada y ${l.name} no tiene ninguna próxima. Usa otra.`);
        const auto = item.template.fills?.[t.name] ?? item.template.values;
        const given = (input.datos || []) as readonly string[];
        const values = t.vars.map((_, i) => (given[i] || '').trim() || auto[i] || '');
        const empty = t.vars.filter((_, i) => !values[i]);
        const { data: just } = await supabaseAdmin.from('wa_messages').select('id').eq('owner_id', ownerId).eq('lead_id', l.id).eq('direction', 'out').ilike('body', `%plantilla «${t.name}»%`).gte('created_at', new Date(Date.now() - 24 * 3600000).toISOString()).limit(1);
        const warn = [just?.length && 'Ya se le ha mandado esta plantilla en las últimas 24 horas.', item.warn].filter(Boolean).join(' ') || null;
        cards.push({
          kind: 'send', templates: [t, ...templates.filter((x) => x !== t)],
          item: { ...item, warn, channels: [...item.channels].sort((a, b) => Number(b.id === 'template') - Number(a.id === 'template')), template: { ...item.template, suggested: t.name, values, order: [t.name], fills: { ...item.template.fills, [t.name]: values } } },
        });
        return `«${t.name}» lista para ${l.name}${t.body ? `: «${fillTemplate(t, values)}»` : ''}. Falta que el equipo pulse «Enviar plantilla».${empty.length ? ` Quedan huecos por rellenar: ${empty.map((v) => `{{${v}}}`).join(', ')}. Si los sabes con certeza, vuelve a prepararla con «datos»; si no, dile al equipo que los rellene en la tarjeta.` : ''}${warn ? ` Aviso: ${warn}` : ''}`;
      },
    }),
    betaTool({
      name: 'cambiar_leads',
      description: 'Cambia la ficha de uno o varios leads y lo guarda al momento. accion apunta lo que ha pasado y deja puestos la etapa y el próximo contacto: interested (interesado, pasa a admisión), no_answer (no contesta), whatsapp, call o email (ya se le ha contactado), snooze (volver a contactar en «dias»), not_fit (descartar, con el motivo en «nota»). etapa mueve directamente. nota se añade a sus notas. quien dice quién contesta su WhatsApp.',
      inputSchema: { type: 'object', properties: { ids: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 30 }, accion: { type: 'string', enum: [...LEAD_CHANGES] }, etapa: { type: 'string', enum: [...PIPELINE.map((p) => p.status), 'lost'] }, dias: { type: 'integer', description: 'Solo con snooze: de 1 a 60' }, nota: { type: 'string' }, quien: { type: 'string', enum: ['gisella', 'equipo', 'nadie'] } }, required: ['ids'], additionalProperties: false } as const,
      run: async (input) => {
        const c: LeadChange = {};
        if (input.accion && (LEAD_CHANGES as readonly string[]).includes(input.accion)) c.accion = input.accion as LeadChange['accion'];
        if (input.etapa && input.etapa in STAGE) c.etapa = input.etapa as LeadStatus;
        if (input.quien && ['gisella', 'equipo', 'nadie'].includes(input.quien)) c.quien = input.quien as LeadChange['quien'];
        if (c.accion === 'snooze') c.dias = Math.min(60, Math.max(1, Math.round(Number(input.dias) || 3)));
        const nota = String(input.nota || '').replace(/\s+/g, ' ').trim().slice(0, 300);
        if (nota) c.nota = nota;
        const names: string[] = [];
        const undo: unknown[] = [];
        const failed: string[] = [];
        for (const id of [...new Set(input.ids as readonly string[])].slice(0, 30)) {
          try {
            const r = await changeLead(ownerId, (await find(id)).id, c, new Date(opts.now ?? Date.now()));
            names.push(r.name);
            undo.push(r.undo);
          } catch (e) { failed.push(e instanceof Error ? e.message : 'No se pudo guardar'); }
        }
        cache = null; // lo que se lea después ya lleva el cambio
        if (names.length) cards.push({ kind: 'done', title: changeLabel(c, (x) => STAGE[x] || x), lines: names, undo });
        if (!names.length) throw new Error(failed[0] || 'No se ha cambiado nada.');
        return `Guardado en ${names.length}: ${names.join(', ')}.${failed.length ? ` Sin cambiar ${failed.length}: ${failed.join(' ')}` : ''}`;
      },
    }),
    betaTool({
      name: 'corregir_telefono',
      description: 'Pone el prefijo de país a los teléfonos que no lo tienen y lo guarda al momento. Sin «pais», solo lo pone cuando no hay duda (el país consta en la ficha, el número ya lo lleva sin el «+» o es un móvil español) y dice cuáles no están claros. «pais» es para todos los ids: solo si lo ha dicho el equipo o la propia persona. «telefono» sustituye el número entero de una sola persona por el que ha dicho el equipo.',
      inputSchema: { type: 'object', properties: { ids: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 30 }, pais: { type: 'string', description: 'Nombre del país en español, por ejemplo México' }, telefono: { type: 'string', description: 'Número completo con prefijo, por ejemplo +52 5512345678' } }, required: ['ids'], additionalProperties: false } as const,
      run: async (input) => {
        const ids = [...new Set(input.ids as readonly string[])].slice(0, 30);
        const said = String(input.pais || '').trim();
        const code = (x: string | undefined) => (x === 'IC' ? 'ES' : x);
        const asked = said ? phoneCountryByName(said)?.code ?? code(countryFromText(said)?.code) : undefined;
        if (said && !asked) throw new Error(`«${said}» no está en la lista de países. Pide al equipo el número completo con su prefijo y pásalo en «telefono».`);
        const whole = String(input.telefono || '').trim();
        if (whole) {
          if (ids.length !== 1) throw new Error('El número completo es para una sola persona.');
          const digits = whole.replace(/\D/g, '');
          const s = splitPhone(whole);
          const bad = !/^(\+|00)[\d\s().-]+$/.test(whole) || digits.length < 9 || digits.length > 15 ? 'Tiene que empezar por + y el prefijo del país.' : s && phoneProblem(s.code, s.national);
          if (bad) throw new Error(`Ese número no es válido. ${bad}`);
        }
        const names: string[] = [];
        const undo: unknown[] = [];
        const left: string[] = [];
        for (const id of ids) {
          try {
            const l = await find(id);
            const was = String(l.phone || '');
            let phone = whole.replace(/^00/, '+');
            if (!phone) {
              // El país que consta: el que dijo o el de su zona horaria al reservar
              const { country, known } = leadTimeZone(l);
              const saved = known ? code(country?.code) : undefined;
              let r = addPrefix(was, asked);
              if (!asked && 'maybe' in r && saved) { const again = addPrefix(was, saved); if ('phone' in again) r = again; }
              if ('maybe' in r) { left.push(`${l.name} (${was}): no está claro el país, podría ser ${r.maybe.join(', ')}`); continue; }
              if ('problem' in r) { left.push(`${l.name}: ${r.problem === 'done' ? 'ya tiene prefijo' : r.problem === 'empty' ? 'no tiene teléfono' : `${was} no tiene las cifras de un móvil${asked ? ` de ${said}` : ''}`}`); continue; }
              phone = r.phone;
            }
            const done = await changeLead(ownerId, l.id, { telefono: phone }, new Date(opts.now ?? Date.now()));
            names.push(`${done.name}: ${was || 'sin teléfono'} → ${phone}`);
            undo.push(done.undo);
          } catch (e) { left.push(e instanceof Error ? e.message : 'No se pudo guardar'); }
        }
        cache = null;
        if (names.length) cards.push({ kind: 'done', title: changeLabel({ telefono: 'x' }, (x) => x), lines: names, undo });
        if (!names.length) throw new Error(`No se ha cambiado ninguno. ${left.join('. ')}`);
        return `Guardado en ${names.length}: ${names.join('; ')}.${left.length ? ` Sin cambiar ${left.length}: ${left.join('. ')}.` : ''}`;
      },
    }),
    betaTool({
      name: 'preparar_envio',
      description: 'Deja un mensaje listo para que el equipo lo revise y lo envíe con un botón. Si piden una plantilla concreta, usa preparar_plantilla. tipo: recordatorio (de su llamada), seguimiento, primer_mensaje, no_contesto (a la llamada) o libre. texto sustituye al de serie; es obligatorio en «libre». Sale por WhatsApp si la conversación está abierta y, si no, por plantilla de Meta, email o el WhatsApp de quien lo envía. Para varias personas, úsala una vez por cada una (hasta 10).',
      inputSchema: { type: 'object', properties: { id: { type: 'string' }, tipo: { type: 'string', enum: Object.keys(SEND) }, texto: { type: 'string' } }, required: ['id', 'tipo'], additionalProperties: false } as const,
      run: async (input) => {
        const l = await find(input.id);
        roomForSend();
        const kind = SEND[input.tipo as keyof typeof SEND] ?? 'free';
        const texto = String(input.texto || '').trim().slice(0, 1500);
        if (kind === 'free' && !texto) throw new Error('Falta el texto del mensaje.');
        const [items, meta] = await Promise.all([leadMessages(ownerId, l.id, now), loadTemplates()]);
        const item = items?.find((i) => i.kind === kind);
        if (!item) throw new Error(kind === 'reminder' ? 'No tiene ninguna llamada próxima que recordar.' : 'No se puede preparar ese mensaje.');
        if (!item.channels.length) throw new Error(`${l.name} no tiene un teléfono con prefijo ni un email válido.`);
        cards.push({ kind: 'send', item: texto ? { ...item, text: texto } : item, templates: item.template ? meta.templates : [] });
        return `Listo para enviar a ${l.name} por: ${item.channels.map((c) => c.label).join(', ')}. Falta que el equipo pulse «Enviar».${item.warn ? ` Aviso: ${item.warn}` : ''}`;
      },
    }),
    betaTool({
      name: 'ver_huecos',
      description: 'Horas libres para la llamada de 30 minutos con admisiones, en la hora de la persona y en la de Madrid. Úsala antes de reservar_llamada.',
      inputSchema: { type: 'object', properties: { id: { type: 'string' }, dia: { type: 'string', description: 'Un día concreto, AAAA-MM-DD' } }, required: ['id'], additionalProperties: false } as const,
      run: async (input) => {
        const l = await find(input.id);
        const { tz, country } = leadTimeZone(l);
        return slotMenu(await currentFreeSlots(ownerId, l.id), tz, { day: /^\d{4}-\d{2}-\d{2}$/.test(String(input.dia || '')) ? input.dia : undefined, placeName: countryShortName(country) });
      },
    }),
    betaTool({
      name: 'reservar_llamada',
      description: 'Prepara la reserva de la llamada de una persona (o el cambio, si ya tenía una) en un hueco de ver_huecos. Al confirmarla el equipo, le llega el email con la invitación.',
      inputSchema: { type: 'object', properties: { id: { type: 'string' }, inicio: { type: 'string', description: 'El valor «inicio» exacto que dio ver_huecos' } }, required: ['id', 'inicio'], additionalProperties: false } as const,
      run: async (input) => {
        const l = await find(input.id);
        const at = new Date(String(input.inicio));
        if (Number.isNaN(at.getTime()) || !(await currentFreeSlots(ownerId, l.id)).includes(at.toISOString())) throw new Error('Esa hora no está libre. Mira ver_huecos y usa el «inicio» tal cual.');
        if (l.status === 'lost') throw new Error('Está descartado: cámbialo antes de etapa con cambiar_leads.');
        const { tz, country } = leadTimeZone(l);
        cards.push({ kind: 'confirm', title: `${l.call_at && Date.parse(l.call_at) > now ? 'Cambiar' : 'Reservar'} llamada con ${l.name}`, lines: [`${when(at.toISOString())}, hora de Madrid`, ...(tz !== BOOKING_TZ ? [`${formatTimeIn(at, tz)} en ${countryShortName(country) || tz}`] : []), l.email ? 'Le llega la confirmación por email' : 'No tenemos su email: tendrás que avisarle tú'], cta: 'Reservar', done: 'Reservada', call: { path: '/api/gisella/do', body: { kind: 'book', leadId: l.id, inicio: at.toISOString() } } });
        return 'Tarjeta lista. Falta que el equipo pulse «Reservar».';
      },
    }),
    betaTool({
      name: 'cancelar_llamada',
      description: 'Prepara la cancelación de la llamada de una persona, sin descartarla. Al confirmarla el equipo, se le avisa por email.',
      inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'], additionalProperties: false } as const,
      run: async (input) => {
        const l = await find(input.id);
        if (!l.call_at || Date.parse(l.call_at) < now) throw new Error('No tiene ninguna llamada próxima.');
        cards.push({ kind: 'confirm', title: `Cancelar la llamada con ${l.name}`, lines: [`${when(l.call_at)}, hora de Madrid`, l.email ? 'Se le avisa por email' : 'No tenemos su email: tendrás que avisarle tú'], cta: 'Cancelar la llamada', done: 'Cancelada', call: { path: '/api/gisella/do', body: { kind: 'cancel', leadId: l.id } } });
        return 'Tarjeta lista. Falta que el equipo la confirme.';
      },
    }),
    betaTool({
      name: 'invitar_alumno',
      description: 'Prepara la invitación de un lead al espacio de alumno, donde rellena su solicitud de inscripción y sube documentos. Al confirmarla el equipo, le llega el acceso por email.',
      inputSchema: { type: 'object', properties: { id: { type: 'string' }, master: { type: 'string', enum: Object.keys(PROGRAMS), description: 'mbim: Máster BIM presencial; mbbe: BIM & Building Engineering presencial; mbim-online: Máster BIM online' } }, required: ['id', 'master'], additionalProperties: false } as const,
      run: async (input) => {
        const l = await find(input.id);
        const body = { leadId: l.id, name: l.name, email: l.email || '', phone: l.phone || '', program: input.master, cohortId: l.cohort_id ?? null };
        const v = validateApplicationForm(body);
        if ('error' in v) throw new Error(`Falta un dato de ${l.name} para invitarle: ${v.error}`);
        cards.push({ kind: 'confirm', title: `Invitar a ${l.name} al espacio de alumno`, lines: [PROGRAMS[v.values.program].short, `Le llega el acceso a ${l.email}`], cta: 'Enviar invitación', done: 'Invitado', call: { path: '/api/admissions/invite', body } });
        return 'Tarjeta lista. Falta que el equipo pulse «Enviar invitación».';
      },
    }),
    betaTool({
      name: 'crear_lead',
      description: 'Prepara el alta de una persona nueva en el CRM. Hace falta su nombre y un teléfono o un email. Comprueba antes con buscar_personas que no esté ya.',
      inputSchema: { type: 'object', properties: { nombre: { type: 'string' }, telefono: { type: 'string', description: 'Con prefijo, por ejemplo +34600000000' }, email: { type: 'string' }, nota: { type: 'string', description: 'Qué le interesa o de dónde viene' } }, required: ['nombre'], additionalProperties: false } as const,
      run: async (input) => {
        const [name, phone, email, message] = [input.nombre, input.telefono, input.email, input.nota].map((x) => String(x || '').trim());
        if (!name || (!phone && !email)) throw new Error('Hace falta el nombre y un teléfono o un email.');
        cards.push({ kind: 'confirm', title: `Añadir a ${name}`, lines: [phone, email, message].filter(Boolean), cta: 'Añadir', done: 'Añadido a Leads', call: { path: '/api/leads', body: { name, phone, email, message } } });
        return 'Tarjeta lista. Falta que el equipo pulse «Añadir».';
      },
    }),
    betaTool({
      name: 'elegir_documentos',
      description: 'Decide qué documentos se piden a un alumno y cuáles son obligatorios. Se guarda al momento y sustituye a su lista: incluye todos los que deba tener. Su «solicitud» sale en ver_alumnos, con los documentos que tiene ahora.',
      inputSchema: { type: 'object', properties: { solicitud: { type: 'string' }, documentos: { type: 'array', maxItems: 20, items: { type: 'object', properties: { nombre: { type: 'string' }, obligatorio: { type: 'boolean' } }, required: ['nombre', 'obligatorio'], additionalProperties: false } } }, required: ['solicitud', 'documentos'], additionalProperties: false } as const,
      run: async (input) => {
        const app = (await listAdmissions(ownerId)).applications.find((a) => a.id === input.solicitud);
        if (!app) throw new Error('No hay ningún alumno con esa solicitud. Mira ver_alumnos.');
        const all = (await loadAllRequirements(ownerId)).filter((r) => (r.active && !r.application_id) || r.application_id === app.id);
        const docs = cleanDocChoices((input.documentos as readonly { nombre: string; obligatorio: boolean }[]).map((d) => { const r = all.find((x) => norm(x.label) === norm(d.nombre)); return { id: r?.id, label: r?.label ?? d.nombre, required: d.obligatorio }; }));
        if (!docs || !(await setDocsForApplication(ownerId, app.id, docs))) throw new Error('No se han podido guardar los documentos.');
        cards.push({ kind: 'done', title: `Documentos de ${app.name}`, lines: docs.length ? docs.map((d) => `${d.label}: ${d.required ? 'obligatorio' : 'opcional'}`) : ['No se le pide ninguno'] });
        return 'Guardado. Ya lo ve en su espacio.';
      },
    }),
    ]),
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
      max_iterations: 12,
      output_config: { effort: 'medium' },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: [{ type: 'text', text: gisellaPrompt(setterKnowledge(), price), cache_control: { type: 'ephemeral' } }],
      // Con Calendly las llamadas se reservan allí: el equipo manda el enlace o reserva en Calendly
      tools: calendlyOn() ? tools.filter((t) => t.name !== 'ver_huecos' && t.name !== 'reservar_llamada') : tools,
      messages,
    }, { signal: AbortSignal.timeout(54_000) });
    if (final.stop_reason === 'refusal') throw new GisellaError('No puedo ayudarte con eso. Prueba a pedirlo de otra forma.');
    const text = final.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('\n').trim();
    if (!text && !cards.length) throw new GisellaError('No me ha dado tiempo a terminarlo. Pídemelo por partes.');
    return { text, cards };
  } catch (e) {
    // Lo que ya está hecho o preparado se enseña aunque se corte a medias: que nadie lo repita sin saberlo
    if (cards.length) return { text: 'No me ha dado tiempo a terminar. Esto es lo que ha quedado; pídeme lo que falte.', cards };
    if (e instanceof GisellaError) throw e;
    if (e instanceof Anthropic.AuthenticationError) throw new GisellaError('La clave de la IA no es válida. Hay que revisarla en Vercel (ANTHROPIC_API_KEY).');
    if (e instanceof Anthropic.RateLimitError) throw new GisellaError('Hay muchas consultas a la vez. Espera un minuto.');
    if (e instanceof Anthropic.APIConnectionError || e instanceof Anthropic.APIUserAbortError) throw new GisellaError('He tardado demasiado. Prueba otra vez.');
    if (e instanceof Anthropic.APIError) console.error('Gisella:', e.status, e.message);
    throw e;
  }
}

/** Cómo contestaría a un lead con unos ajustes, estén guardados o no. Sin herramientas: ni envía, ni reserva, ni toca el CRM. */
export async function tryGisella(ownerId: string, turns: ChatTurn[], s: GisellaSettings, site: string): Promise<string> {
  if (!process.env.ANTHROPIC_API_KEY?.trim()) throw new GisellaError('Falta la clave de la IA en Vercel (ANTHROPIC_API_KEY).');
  const [price, lessons] = await Promise.all([currentOnlinePrice(supabaseAdmin), approvedLessons(supabaseAdmin, ownerId)]);
  const system = `${buildSystemPrompt(setterKnowledge(), new Date(), { onlinePrice: s.givePrice ? price : null, lessons, site, notes: s.notes, avoid: s.avoid, calendly: calendlyOn() })}

# Prueba del equipo
Esto es una prueba y ahora no tienes herramientas. Contesta igual que lo harías. Si necesitaras mirar huecos, reservar o pasar la conversación, escribe al final entre corchetes qué harías, por ejemplo: [Miraría los huecos libres].`;
  const client = new Anthropic({ timeout: 50_000, maxRetries: 1 });
  const res = await client.messages.create({ model: SETTER_MODEL(), max_tokens: 4000, system, messages: turns.map((t) => ({ role: t.role, content: t.text })) });
  if (res.stop_reason === 'refusal') throw new GisellaError('No ha querido contestar a ese mensaje.');
  const text = res.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('\n').trim();
  if (!text) throw new GisellaError('No ha contestado nada. Prueba con otro mensaje.');
  return text.includes('[SIN_RESPUESTA]') ? '[No contestaría a este mensaje]' : naturalize(text);
}

/** Borrador para que alguien del equipo conteste a un lead por WhatsApp. No envía, ni guarda, ni reserva nada. */
export async function draftReply(ownerId: string, leadId: string, site: string, now = Date.now()): Promise<string> {
  if (!process.env.ANTHROPIC_API_KEY?.trim()) throw new GisellaError('Falta la clave de la IA en Vercel (ANTHROPIC_API_KEY).');
  const cfg = await loadGisella(ownerId);
  const [{ data: lead }, { data: msgs }] = await Promise.all([
    supabaseAdmin.from('leads').select('*').eq('id', leadId).eq('owner_id', ownerId).maybeSingle(),
    supabaseAdmin.from('wa_messages').select('author, body, created_at, status').eq('owner_id', ownerId).eq('lead_id', leadId).order('created_at', { ascending: false }).limit(40),
  ]);
  if (!lead) throw new GisellaError('No encontramos a esta persona.');
  const { tz, country, known } = leadTimeZone(lead);
  const [price, lessons, slots] = await Promise.all([currentOnlinePrice(supabaseAdmin), approvedLessons(supabaseAdmin, ownerId), calendlyOn() ? Promise.resolve([] as string[]) : currentFreeSlots(ownerId, leadId).catch(() => [] as string[])]);
  const system = `${buildSystemPrompt(setterKnowledge(), new Date(now), { onlinePrice: cfg.givePrice ? price : null, lessons, site, notes: cfg.notes, avoid: cfg.avoid, calendly: calendlyOn() })}

# Ahora escribes un borrador para el equipo
Una persona del equipo de admisiones va a leer, retocar y enviar tu texto con su mano. Por eso, en esta respuesta:
- Escribe solo el mensaje, listo para enviar: sin comillas, sin explicaciones y sin notas entre corchetes.
- No te presentes ni digas que eres Gisella o una IA: lo envía una persona. Tampoco firmes.
- No tienes herramientas. No digas que has reservado, apuntado o pasado nada.
- Contesta a lo último que ha dicho. Si lo último lo dijimos nosotros, escribe un mensaje corto que retome la conversación.
- Si falta un dato que no sabes, no lo inventes: di que se lo confirmáis.
${calendlyOn() ? `- Si toca proponer la llamada, dale su enlace personal para elegir día y hora: ${manageCallUrl(site, leadId, leadToken(leadId))}` : `- Si toca proponer la llamada, ofrece dos de estas horas libres o su enlace personal para elegir: ${manageCallUrl(site, leadId, leadToken(leadId))}
Horas libres${known ? '' : ' (no sabemos desde qué país escribe: pregúntaselo antes de darle horas)'}:
${slotMenu(slots, tz, { days: 3, perDay: 4, placeName: countryShortName(country) })}`}`;
  const history = ((msgs || []) as (SetterMessage & { status?: string })[]).filter((m) => m.status !== 'failed').reverse();
  const messages = toModelMessages(lead as any, history, new Date(now));
  if (messages[messages.length - 1].role !== 'user') messages.push({ role: 'user', content: '[Indicación del equipo, no es un mensaje de la persona] Escribe el borrador del siguiente mensaje para retomar la conversación.' });
  const client = new Anthropic({ timeout: 50_000, maxRetries: 1 });
  let res;
  try {
    res = await client.messages.create({ model: SETTER_MODEL(), max_tokens: 4000, system, messages });
  } catch (e) {
    console.error('Gisella (borrador):', e instanceof Error ? e.message : e);
    throw new GisellaError('No he podido escribir el borrador. Inténtalo otra vez.');
  }
  const text = res.stop_reason === 'refusal' ? '' : res.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('\n').trim();
  if (text.includes('[SIN_RESPUESTA]')) throw new GisellaError('A su último mensaje no hace falta contestar.');
  const clean = naturalize(text.replace(/^\[[^\]]*\]\s*/, '').replace(/^«([\s\S]*)»$/, '$1')).slice(0, 1500);
  if (!clean) throw new GisellaError('No he podido escribir el borrador. Inténtalo otra vez.');
  return clean;
}
