/**
 * El motor del setter: une WhatsApp, el CRM y la IA.
 *  - startConversation: primer mensaje (plantilla aprobada) en cuanto entra un lead con teléfono. Solo si TOMAS_STARTS.
 *  - handleInbound: cada mensaje que llega por WhatsApp se guarda en su lead y, si la IA lleva la conversación, contesta.
 *  - runPendingFirstContacts: los leads que entraron sin poder escribirles (sin plantilla aún) reciben su primer mensaje en cuanto se pueda.
 *  - runFollowups: si no responde, hasta 3 recordatorios (al día siguiente, a los 3 días y a los 7) y se para.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { phoneKey } from '@/lib/leadActions';
import { sendTemplate, sendText, waRecipient, whatsappConfigured, withinServiceWindow, type InboundMessage } from '@/lib/whatsappCloud';
import { setterTurn, type SetterLead, type SetterMessage } from '@/lib/setter/brain';
import { notifyHandoff, notifyTomasFailed } from '@/lib/setter/teamRelay';
import { leadTimeZone } from '@/lib/setter/slots';
import { BOOKING_TZ, countryShortName, formatDateIn, formatTimeIn } from '@/lib/booking';
import { sendTelegram } from '@/lib/telegram';
import { EXPLORING } from '@/lib/enroll';
import { mailerFor, resolveLeadMailer, sendLeadMail } from '@/lib/leadMailer';
import { isValidEmail } from '@/lib/validation';
import { esc } from '@/lib/emailTemplates';
import { TOMAS_CHATS, TOMAS_STARTS, WA_API, WA_TEMPLATES } from '@/lib/conversation';

const LEAD_FIELDS = 'id, owner_id, name, phone, email, status, notes, answers, message, created_at, setter_mode, wa_last_inbound_at, setter_followups, contact_attempts, last_contact_at, call_at';
const OPEN = ['new', 'contacted', 'admission', 'call', 'followup'];
/**
 * Un solo mensaje para retomar la conversación (el de Gisella si la ventana de 24 h sigue abierta, o la plantilla
 * de seguimiento al día siguiente). Si después de eso no contesta en DISCARD_AFTER_DAYS días, queda descartado.
 */
export const FOLLOWUP_DAYS = [1];
export const DISCARD_AFTER_DAYS = 3;

export function setterEnabled(): boolean {
  return whatsappConfigured() && !!process.env.ANTHROPIC_API_KEY?.trim() && process.env.SETTER_ENABLED !== 'false';
}

function firstName(name: string): string {
  const f = (name || '').trim().split(/\s+/)[0] || '';
  return f.includes('@') || /\d/.test(f) ? '' : f.charAt(0).toUpperCase() + f.slice(1).toLowerCase();
}

async function saveMessage(
  supabase: SupabaseClient,
  row: { owner_id: string; lead_id: string; direction: 'in' | 'out'; author: SetterMessage['author']; body: string; wa_message_id?: string | null; status?: string }
): Promise<boolean> {
  const { error } = await supabase.from('wa_messages').insert(row);
  return !error; // un wa_message_id repetido (Meta reenvía avisos) falla por la restricción única: no se duplica
}

/** Deja en la conversación del CRM por qué Gisella no ha contestado, para que no falle en silencio. */
export async function noteNoReply(supabase: SupabaseClient, leadId: string, why: string, siteOrigin?: string): Promise<void> {
  const { data: lead } = await supabase.from('leads').select('owner_id, name, phone').eq('id', leadId).maybeSingle();
  if (!lead) return;
  await saveMessage(supabase, { owner_id: lead.owner_id, lead_id: leadId, direction: 'out', author: 'ai', body: `Gisella no ha contestado a este mensaje.\n\n[No enviado: ${why.slice(0, 300)}]`, status: 'failed' });
  if (siteOrigin) await notifyTomasFailed(siteOrigin, { id: leadId, name: lead.name, phone: lead.phone }, why).catch(() => false);
}

async function history(supabase: SupabaseClient, leadId: string): Promise<SetterMessage[]> {
  // Lo que no llegó a enviarse (status «failed») la persona no lo ha visto: Gisella tampoco debe darlo por dicho
  const { data } = await supabase.from('wa_messages').select('author, body, created_at, status').eq('lead_id', leadId).order('created_at', { ascending: false }).limit(40);
  return ((data || []) as (SetterMessage & { status?: string })[])
    .filter((m) => m.status !== 'failed')
    .reverse()
    .map(({ author, body, created_at }) => ({ author, body, created_at }) as SetterMessage);
}

/** Lo que cuenta como «hemos contactado» para el CRM (Hoy toca y el descarte automático). */
function contactUpdate(lead: any, now = new Date()) {
  return {
    last_contact_at: now.toISOString(),
    contact_attempts: (lead.contact_attempts || 0) + 1,
    next_action_at: new Date(now.getTime() + 86400000).toISOString(),
    updated_at: now.toISOString(),
  };
}

/** Primer mensaje al lead (plantilla aprobada, porque es él quien no ha escrito todavía). */
export async function startConversation(supabase: SupabaseClient, leadId: string): Promise<{ sent: boolean; reason?: string }> {
  if (!setterEnabled()) return { sent: false, reason: 'setter apagado o sin configurar' };
  if (!TOMAS_STARTS) return { sent: false, reason: 'no aplica: Gisella espera a que escriba la persona' };
  const template = process.env.WHATSAPP_TEMPLATE_FIRST?.trim();
  if (!template) return { sent: false, reason: 'falta WHATSAPP_TEMPLATE_FIRST' };
  const { data: lead } = await supabase.from('leads').select(LEAD_FIELDS).eq('id', leadId).maybeSingle();
  if (!lead || lead.setter_mode !== 'ai' || !OPEN.includes(lead.status)) return { sent: false, reason: 'no aplica' };
  if (lead.call_at) return { sent: false, reason: 'no aplica: ya tiene llamada reservada' };
  const to = waRecipient(lead.phone);
  if (!to) return { sent: false, reason: 'teléfono sin prefijo de país' };
  const interest = lead.answers?.needs?.[0] || 'Máster BIM';
  const res = await sendTemplate(to, template, [firstName(lead.name) || 'qué tal', interest]);
  if (!res.ok) return { sent: false, reason: res.error };
  await saveMessage(supabase, { owner_id: lead.owner_id, lead_id: lead.id, direction: 'out', author: 'system', body: `Primer contacto (plantilla «${template}») sobre ${interest}`, wa_message_id: res.id, status: 'sent' });
  // Si Gisella no conversa, este es el único aviso: cuenta ya como seguimiento para que no salga un segundo mensaje
  await supabase.from('leads').update({ ...contactUpdate(lead), ...(TOMAS_CHATS ? {} : { setter_followups: 1 }), ...(lead.status === 'new' ? { status: 'contacted' } : {}) }).eq('id', lead.id);
  return { sent: true };
}

/** Busca el lead de ese teléfono (el más reciente abierto) o crea uno nuevo si nos escribe alguien que no conocemos. */
async function findOrCreateLead(supabase: SupabaseClient, ownerId: string, msg: InboundMessage): Promise<{ lead: any; created: boolean }> {
  const key = phoneKey(msg.from);
  const { data: recent } = await supabase.from('leads').select(LEAD_FIELDS).eq('owner_id', ownerId).order('created_at', { ascending: false }).limit(1000);
  const mine = (recent || []).filter((l: any) => key && phoneKey(l.phone) === key);
  const open = mine.find((l: any) => OPEN.includes(l.status)) || mine[0];
  if (open) return { lead: open, created: false };
  const { data: created } = await supabase
    .from('leads')
    .insert({
      owner_id: ownerId,
      name: msg.name || `WhatsApp +${msg.from}`,
      email: '',
      phone: `+${msg.from}`,
      message: 'Nos ha escrito directamente por WhatsApp.',
      source: 'whatsapp',
      kind: 'proposal',
      answers: { origin: { referrer: 'whatsapp', landing: '', page: '' } },
      next_action_at: new Date().toISOString(),
    })
    .select(LEAD_FIELDS)
    .single();
  return { lead: created, created: !!created };
}

/** Guarda un mensaje entrante. Devuelve el lead si hay que contestar (la IA lleva la conversación). */
export async function recordInbound(supabase: SupabaseClient, ownerId: string, msg: InboundMessage): Promise<{ lead: any; isNew: boolean; created: boolean } | null> {
  const { lead, created } = await findOrCreateLead(supabase, ownerId, msg);
  if (!lead) return null;
  const isNew = await saveMessage(supabase, { owner_id: ownerId, lead_id: lead.id, direction: 'in', author: 'lead', body: msg.text, wa_message_id: msg.waId, status: 'received' });
  if (!isNew) return null;
  const now = new Date(msg.timestamp || Date.now()).toISOString();
  // Si se descartó solo por no contestar y ahora escribe, vuelve a estar en curso
  const reopen = lead.status === 'lost' && lead.answers?.auto_lost ? { status: 'contacted', next_action_at: new Date().toISOString() } : {};
  await supabase.from('leads').update({ wa_last_inbound_at: now, setter_followups: 0, ...reopen, updated_at: new Date().toISOString() }).eq('id', lead.id);
  lead.wa_last_inbound_at = now;
  if (reopen.status) lead.status = reopen.status;
  return { lead, isNew, created };
}

const FIRST_REPLY_PROMPT =
  '[Contexto interno, no es un mensaje de la persona] Es la primera vez que esta persona escribe y todavía no le has contestado. Escríbele tu primer mensaje.';

/** La IA contesta, salvo que una persona haya tomado la conversación o haya llegado otro mensaje justo después. */
export async function replyIfAi(supabase: SupabaseClient, leadId: string, triggeredByWaId: string, siteOrigin: string): Promise<{ replied: boolean; reason?: string }> {
  if (!TOMAS_CHATS) return { replied: false, reason: 'lo lleva una persona' };
  if (!setterEnabled()) return { replied: false, reason: 'setter apagado' };
  const { data: lead } = await supabase.from('leads').select(LEAD_FIELDS).eq('id', leadId).maybeSingle();
  if (!lead || lead.setter_mode !== 'ai') return { replied: false, reason: 'lo lleva una persona' };
  // Si la persona manda varios mensajes seguidos, contesta solo al último (todos van en el historial)
  const { data: last } = await supabase.from('wa_messages').select('wa_message_id').eq('lead_id', leadId).eq('direction', 'in').order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (last?.wa_message_id && last.wa_message_id !== triggeredByWaId) return { replied: false, reason: 'hay un mensaje más reciente' };
  const to = waRecipient(lead.phone);
  if (!to || !withinServiceWindow(lead.wa_last_inbound_at)) return { replied: false, reason: 'fuera de la ventana de 24 h' };

  const past = await history(supabase, leadId);
  let { reply, handoff, handoffReason } = await setterTurn(supabase, lead as SetterLead, past, siteOrigin);
  // Quien nos escribe por primera vez siempre recibe respuesta
  if (!reply && !handoff && !past.some((m) => m.author === 'ai' || m.author === 'human')) {
    ({ reply, handoff, handoffReason } = await setterTurn(supabase, lead as SetterLead, past, siteOrigin, { nudge: FIRST_REPLY_PROMPT }));
    if (!reply && !handoff) throw new Error('Gisella no ha dado con una respuesta para su primer mensaje. Contéstale tú.');
  }
  if (handoff) {
    // Al grupo de Telegram del equipo: desde ahí se le contesta respondiendo al aviso
    const lastFromLead = [...past].reverse().find((m) => m.author === 'lead')?.body || null;
    await notifyHandoff(siteOrigin, lead, handoffReason || 'Necesita a una persona', lastFromLead).catch(() => false);
  }
  if (!reply) return { replied: false, reason: 'no hacía falta contestar' };
  const res = await sendText(to, reply);
  if (!res.ok) {
    // Que se vea en la conversación del CRM: la respuesta que no salió y por qué
    console.error('setter: WhatsApp no aceptó la respuesta', res.error);
    await saveMessage(supabase, { owner_id: lead.owner_id, lead_id: lead.id, direction: 'out', author: 'ai', body: `${reply}\n\n[No enviado: ${String(res.error || 'error desconocido').slice(0, 300)}]`, status: 'failed' });
    await notifyTomasFailed(siteOrigin, lead, `WhatsApp no aceptó la respuesta: ${String(res.error || 'error desconocido')}`).catch(() => false);
    return { replied: false, reason: res.error };
  }
  await saveMessage(supabase, { owner_id: lead.owner_id, lead_id: lead.id, direction: 'out', author: 'ai', body: reply, wa_message_id: res.id, status: 'sent' });
  const { data: fresh } = await supabase.from('leads').select('contact_attempts').eq('id', leadId).maybeSingle();
  await supabase.from('leads').update(contactUpdate(fresh || lead)).eq('id', lead.id);
  return { replied: true };
}

/** Mensaje escrito por alguien del equipo desde el CRM: se envía por la API y la IA deja de contestar a ese lead. */
export async function sendHumanMessage(supabase: SupabaseClient, leadId: string, body: string): Promise<{ ok: boolean; error?: string }> {
  const { data: lead } = await supabase.from('leads').select(LEAD_FIELDS).eq('id', leadId).maybeSingle();
  if (!lead) return { ok: false, error: 'Lead no encontrado' };
  const to = waRecipient(lead.phone);
  if (!to) return { ok: false, error: 'El teléfono no tiene prefijo de país' };
  if (!withinServiceWindow(lead.wa_last_inbound_at)) return { ok: false, error: 'Han pasado más de 24 h desde su último mensaje: WhatsApp solo deja escribirle con una plantilla aprobada, no con texto libre. Llámale o espera a que vuelva a escribir.' };
  const res = await sendText(to, body);
  if (!res.ok) return { ok: false, error: res.error };
  await saveMessage(supabase, { owner_id: lead.owner_id, lead_id: lead.id, direction: 'out', author: 'human', body, wa_message_id: res.id, status: 'sent' });
  await supabase.from('leads').update({ ...contactUpdate(lead), setter_mode: 'human' }).eq('id', lead.id);
  return { ok: true };
}

/** El equipo reabre una conversación cerrada (más de 24 h) con la plantilla de seguimiento aprobada. */
export function followupTemplateName(): string | null {
  return process.env.WHATSAPP_TEMPLATE_FOLLOWUP?.trim() || null;
}
export async function sendTeamTemplate(supabase: SupabaseClient, leadId: string): Promise<{ ok: boolean; error?: string }> {
  const template = followupTemplateName();
  if (!whatsappConfigured() || !template) return { ok: false, error: 'Todavía no hay plantilla de seguimiento aprobada en WhatsApp.' };
  const { data: lead } = await supabase.from('leads').select(LEAD_FIELDS).eq('id', leadId).maybeSingle();
  if (!lead) return { ok: false, error: 'Lead no encontrado' };
  const to = waRecipient(lead.phone);
  if (!to) return { ok: false, error: 'El teléfono no tiene prefijo de país' };
  const res = await sendTemplate(to, template, [firstName(lead.name) || 'qué tal']);
  if (!res.ok) return { ok: false, error: res.error };
  await saveMessage(supabase, { owner_id: lead.owner_id, lead_id: lead.id, direction: 'out', author: 'human', body: `Plantilla de seguimiento («${template}»)`, wa_message_id: res.id, status: 'sent' });
  await supabase.from('leads').update({ ...contactUpdate(lead), setter_mode: 'human' }).eq('id', lead.id);
  return { ok: true };
}

/** ¿Toca recordatorio? Sin respuesta desde nuestro último mensaje y han pasado los días de su turno. */
export function followupDue(lead: { setter_followups?: number | null; last_contact_at?: string | null; wa_last_inbound_at?: string | null }, now = Date.now()): boolean {
  const n = lead.setter_followups || 0;
  if (n >= FOLLOWUP_DAYS.length || !lead.last_contact_at) return false;
  const lastOut = new Date(lead.last_contact_at).getTime();
  if (lead.wa_last_inbound_at && new Date(lead.wa_last_inbound_at).getTime() > lastOut) return false; // ya contestó
  const wait = (FOLLOWUP_DAYS[n] - (n ? FOLLOWUP_DAYS[n - 1] : 0)) * 86400000;
  return now - lastOut >= wait - 3600000;
}

/** Primer contacto pendiente: lead de Gisella que aún no ha recibido nada (entró cuando no había plantilla o falló el envío). */
export const PENDING_MAX_DAYS = 10;
export function awaitingFirstContact(
  lead: { setter_mode?: string | null; status?: string | null; contact_attempts?: number | null; last_contact_at?: string | null; wa_last_inbound_at?: string | null; created_at?: string | null; call_at?: string | null },
  now = Date.now(),
  starts = TOMAS_STARTS,
): boolean {
  if (!starts) return false;
  if (lead.setter_mode !== 'ai' || lead.status !== 'new' || lead.call_at) return false;
  if ((lead.contact_attempts || 0) > 0 || lead.last_contact_at || lead.wa_last_inbound_at) return false;
  return !lead.created_at || now - new Date(lead.created_at).getTime() <= PENDING_MAX_DAYS * 86400000;
}

/** Minutos que se le dan para reservar solo antes de avisarle. */
export const NOTICE_AFTER_MIN = 20;

/**
 * ¿Toca escribirle por primera vez a quien dejó sus datos y no ha reservado? Se le deja un rato para que reserve solo. No a quien nos ha escrito,
 * ni a quien dijo que solo está mirando, ni de noche en su país.
 */
export function noticeDue(lead: Parameters<typeof awaitingFirstContact>[0] & { phone?: string | null; answers?: any }, now = Date.now()): boolean {
  if (!awaitingFirstContact(lead, now, TOMAS_STARTS)) return false;
  if (!lead.created_at || now - new Date(lead.created_at).getTime() < NOTICE_AFTER_MIN * 60000) return false;
  if (lead.answers?.timeline === EXPLORING) return false;
  return !isQuietHour(leadTimeZone(lead as any).tz, now);
}

/** Manda el primer mensaje a todos los que esperan a Gisella (hasta `limit`). Devuelve cuántos se han enviado. */
export async function runPendingFirstContacts(supabase: SupabaseClient, ownerId: string, limit = 25): Promise<number> {
  if (!TOMAS_STARTS || !setterEnabled() || !process.env.WHATSAPP_TEMPLATE_FIRST?.trim()) return 0;
  const { data } = await supabase.from('leads').select(LEAD_FIELDS).eq('owner_id', ownerId).eq('setter_mode', 'ai').eq('status', 'new').order('created_at', { ascending: true });
  let sent = 0;
  for (const lead of (data || []).filter((l: any) => noticeDue(l)).slice(0, limit)) {
    const r = await startConversation(supabase, lead.id).catch(() => ({ sent: false }));
    if (r.sent) sent++;
  }
  return sent;
}

/** Horas sin respuesta antes de que Gisella retome una conversación abierta (dentro de las 24 h de WhatsApp). */
export const NUDGE_AFTER_H = 4;

/**
 * Qué le toca a un lead que no contesta:
 *  - nada si ya tiene llamada reservada (no se le insiste);
 *  - «ai»: ya ha hablado con nosotros y la ventana de 24 h sigue abierta → Gisella le escribe un mensaje propio (gratis);
 *  - «template»: no hubo conversación abierta y ha pasado un día → plantilla de seguimiento (una sola vez);
 *  - «discard»: ya se le escribió para seguir y lleva DISCARD_AFTER_DAYS días sin contestar → descartado.
 */
export function nextNudge(
  lead: { setter_followups?: number | null; last_contact_at?: string | null; wa_last_inbound_at?: string | null; call_at?: string | null; status?: string | null },
  now = Date.now(),
): 'ai' | 'template' | 'discard' | null {
  if (lead.call_at) return null;
  if (!lead.last_contact_at) return null;
  const lastOut = new Date(lead.last_contact_at).getTime();
  const lastIn = lead.wa_last_inbound_at ? new Date(lead.wa_last_inbound_at).getTime() : 0;
  if (lastIn > lastOut) return null; // ya contestó: le toca a Gisella, no un recordatorio
  if (lastIn && (lead.setter_followups || 0) === 0 && now - lastIn < 23 * 3600000 && now - lastOut >= NUDGE_AFTER_H * 3600000) return 'ai';
  if (followupDue(lead, now)) return 'template';
  // Ya se le escribió para seguir y no ha contestado: se descarta (salvo si él mismo lo dejó para más adelante)
  if ((lead.setter_followups || 0) >= FOLLOWUP_DAYS.length && lead.status !== 'followup' && now - lastOut >= DISCARD_AFTER_DAYS * 86400000 - 3600000) return 'discard';
  return null;
}

const NUDGE_PROMPT =
  '[Contexto interno, no es un mensaje de la persona] La persona no ha contestado a tu último mensaje desde hace unas horas y aún no ha reservado la llamada. Escríbele un único mensaje corto, cariñoso y natural para retomar la conversación donde se quedó (sin repetir lo que ya le dijiste y sin presionar). Si dejaste algo sin contestar, contéstaselo ahora. Si ya le habías propuesto la llamada, pregúntale de forma sencilla si le encaja alguna hora o prefiere otro día (mira ver_huecos si hace falta); si aún no tocaba, sigue la conversación con una pregunta. Si no tiene sentido escribirle (se despidió, dijo que no le interesa o que lo pensaría con calma), responde [SIN_RESPUESTA].';

/** Hora local de la persona (0-23), para no escribirle de madrugada. */
export function localHour(tz: string, now = Date.now()): number {
  const h = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', hourCycle: 'h23' }).format(new Date(now));
  return Number(h) % 24;
}
export const QUIET_HOURS = { from: 21, to: 9 };
export const isQuietHour = (tz: string, now = Date.now()) => {
  const h = localHour(tz, now);
  return h >= QUIET_HOURS.from || h < QUIET_HOURS.to;
};

/** Seguimientos (los lanzan la tarea de cada hora y la diaria). Devuelve cuántos mensajes se han enviado. */
export async function runFollowups(supabase: SupabaseClient, ownerId: string, siteOrigin = ''): Promise<number> {
  const template = process.env.WHATSAPP_TEMPLATE_FOLLOWUP?.trim();
  // Sin conversación automática no hay seguimientos ni descarte por no contestarlos: decide el equipo
  if (!TOMAS_CHATS || !setterEnabled()) return 0;
  const { data } = await supabase.from('leads').select(LEAD_FIELDS).eq('owner_id', ownerId).eq('setter_mode', 'ai').in('status', ['new', 'contacted', 'followup']);
  let sent = 0;
  const discarded: string[] = [];
  for (const lead of data || []) {
    const kind = nextNudge(lead);
    if (!kind) continue;
    if (kind === 'discard') {
      const note = `[${new Date().toLocaleString('es-ES', { timeZone: BOOKING_TZ, dateStyle: 'short', timeStyle: 'short' })}] Descartado automáticamente: no contestó al mensaje de seguimiento.`;
      const { error } = await supabase
        .from('leads')
        .update({ status: 'lost', notes: lead.notes ? `${lead.notes}\n${note}` : note, answers: { ...(lead.answers || {}), auto_lost: new Date().toISOString() }, next_action_at: null, updated_at: new Date().toISOString() })
        .eq('id', lead.id)
        .eq('status', lead.status);
      if (!error) discarded.push(String(lead.name || lead.phone || 'Sin nombre'));
      continue;
    }
    const to = waRecipient(lead.phone);
    if (!to) continue;
    if (isQuietHour(leadTimeZone(lead).tz)) continue; // de noche en su país: se le escribe en la siguiente pasada
    if (kind === 'ai') {
      try {
        const past = await history(supabase, lead.id);
        const { reply, handoff, handoffReason } = await setterTurn(supabase, lead as SetterLead, past, siteOrigin, { nudge: NUDGE_PROMPT });
        if (handoff) await notifyHandoff(siteOrigin, lead, handoffReason || 'Necesita a una persona', null).catch(() => false);
        // Aunque decida no escribir, cuenta como paso hecho: el siguiente será la plantilla por días
        if (!reply) {
          await supabase.from('leads').update({ setter_followups: 1 }).eq('id', lead.id);
          continue;
        }
        const res = await sendText(to, reply);
        if (!res.ok) continue;
        await saveMessage(supabase, { owner_id: ownerId, lead_id: lead.id, direction: 'out', author: 'ai', body: reply, wa_message_id: res.id, status: 'sent' });
        await supabase.from('leads').update({ ...contactUpdate(lead), setter_followups: 1 }).eq('id', lead.id);
        sent++;
      } catch (e) {
        console.error('setter: no se pudo retomar la conversación', e);
      }
      continue;
    }
    if (!template) continue;
    const res = await sendTemplate(to, template, [firstName(lead.name) || 'qué tal']);
    if (!res.ok) continue;
    await saveMessage(supabase, { owner_id: ownerId, lead_id: lead.id, direction: 'out', author: 'system', body: `Recordatorio ${(lead.setter_followups || 0) + 1} (plantilla «${template}»)`, wa_message_id: res.id, status: 'sent' });
    await supabase.from('leads').update({ ...contactUpdate(lead), setter_followups: (lead.setter_followups || 0) + 1 }).eq('id', lead.id);
    sent++;
  }
  if (discarded.length) {
    const list = discarded.slice(0, 15).map((n) => `• ${n.replace(/[<>&]/g, '')}`).join('\n');
    await sendTelegram(
      `🗂️ <b>${discarded.length} ${discarded.length === 1 ? 'lead descartado' : 'leads descartados'}</b> por no contestar al seguimiento\n${list}${discarded.length > 15 ? `\n…y ${discarded.length - 15} más` : ''}\nSi alguno vuelve a escribir, se reabre solo.`,
      siteOrigin ? { label: 'Ver leads', url: `${siteOrigin.replace(/\/$/, '')}/portal/leads?vista=todos` } : undefined,
    ).catch(() => false);
  }
  return sent;
}

/* ── Recordatorio de la llamada ── */

/**
 * Un aviso por llamada, entre 3 h y 45 min antes (la tarea pasa cada hora). Si la conversación de WhatsApp
 * sigue abierta (24 h) va como mensaje normal con el enlace de Meet; si no, con la plantilla de Utilidad
 * WHATSAPP_TEMPLATE_REMINDER. Si no se puede de ninguna forma, se avisa al equipo para que lo haga a mano.
 */
export const REMINDER_WINDOW_H = { from: 0.75, to: 3 };

export function reminderDue(
  lead: { status?: string | null; call_at?: string | null; answers?: any },
  now = Date.now(),
): boolean {
  if (!lead.call_at || !OPEN.includes(lead.status || '')) return false;
  const at = new Date(lead.call_at).getTime();
  if (Number.isNaN(at)) return false;
  if (lead.answers?.call_reminder === new Date(at).toISOString()) return false; // ya avisado de esta llamada
  return at - now >= REMINDER_WINDOW_H.from * 3600000 && at - now <= REMINDER_WINDOW_H.to * 3600000;
}

/** Variables de la plantilla: nombre, día y hora en la zona del lead («11:00 (hora de Colombia)»). */
export function reminderParams(lead: { name: string; phone: string | null; answers: any; call_at: string }): string[] {
  const { tz, country } = leadTimeZone(lead);
  const place = tz === BOOKING_TZ ? 'hora de Madrid' : `hora de ${countryShortName(country) || tz}`;
  return [firstName(lead.name) || 'qué tal', formatDateIn(lead.call_at, tz).toLowerCase().replace(',', ''), `${formatTimeIn(lead.call_at, tz)} (${place})`];
}

/** Recordatorio en texto libre (dentro de la ventana de 24 h), con el enlace de Meet si lo hay. */
export function reminderText(lead: { name: string; phone: string | null; answers: any; call_at: string }, now = Date.now()): string {
  const [name, day, time] = reminderParams(lead);
  const { tz } = leadTimeZone(lead);
  const today = formatDateIn(new Date(now), tz).toLowerCase().replace(',', '') === day;
  const when = today ? `hoy a las ${time}` : `el ${day} a las ${time}`;
  const meet = lead.answers?.meet?.url;
  return meet
    ? `Hola ${name}, te recuerdo la llamada con el equipo de admisiones ${when}. Es por videollamada, entra desde aquí: ${meet}`
    : `Hola ${name}, te recuerdo la llamada con el equipo de admisiones ${when}. Te llamamos a este número.`;
}

/** Código de la sala de Meet («abc-defg-hij») para el botón de la plantilla con videollamada. */
export function meetCode(url: unknown): string | null {
  const m = typeof url === 'string' ? /^https:\/\/meet\.google\.com\/([a-z0-9-]{6,40})(?:[/?#]|$)/i.exec(url) : null;
  return m ? m[1] : null;
}

/** Recordatorio de la llamada por email, cuando el WhatsApp no está en la API. */
async function emailReminder(supabase: SupabaseClient, ownerId: string, lead: any, text: string): Promise<{ ok: boolean; error?: string }> {
  if (!isValidEmail(lead.email || '')) return { ok: false, error: 'no tenemos su email' };
  try {
    const mailer = await resolveLeadMailer(supabase, ownerId);
    if (!mailer) return { ok: false, error: 'el correo no está configurado' };
    const [, day, time] = reminderParams(lead);
    const meet = lead.answers?.meet?.url;
    const html = `<p>${esc(meet ? text.slice(0, text.lastIndexOf(' ')) : text)}${meet ? ` <a href="${esc(meet)}">${esc(meet)}</a>` : ''}</p><p>Si necesitas cambiar la hora, responde a este correo.</p><p>Admisiones · IDESIE</p>`;
    await sendLeadMail(mailerFor(mailer, lead.email), { subject: `Tu llamada con IDESIE: ${day}, ${time}`, html, text: `${text}\n\nSi necesitas cambiar la hora, responde a este correo.\n\nAdmisiones · IDESIE`, replyTo: mailer.to.split(',')[0].trim(), idempotencyKey: `call-reminder-${lead.id}-${lead.call_at}` });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'no se pudo enviar el email' };
  }
}

export async function runCallReminders(supabase: SupabaseClient, ownerId: string, siteOrigin: string, now = Date.now()): Promise<number> {
  if (WA_API && WA_TEMPLATES && !whatsappConfigured()) return 0;
  const plainTemplate = process.env.WHATSAPP_TEMPLATE_REMINDER?.trim();
  const meetTemplate = process.env.WHATSAPP_TEMPLATE_REMINDER_MEET?.trim();
  const { data } = await supabase
    .from('leads')
    .select(LEAD_FIELDS)
    .eq('owner_id', ownerId)
    .not('call_at', 'is', null)
    .gte('call_at', new Date(now).toISOString())
    .lte('call_at', new Date(now + REMINDER_WINDOW_H.to * 3600000).toISOString());
  let sent = 0;
  for (const lead of (data || []).filter((l: any) => reminderDue(l, now))) {
    const to = waRecipient(lead.phone);
    const open = withinServiceWindow(lead.wa_last_inbound_at);
    const text = reminderText(lead, now);
    // Con videollamada: la plantilla con botón al Meet; si no la hay, la normal (el enlace le llega por email)
    const code = meetCode(lead.answers?.meet?.url);
    const template = code && meetTemplate ? meetTemplate : plainTemplate;
    // Fuera de las 24 h y sin plantillas, el recordatorio va por email
    const byEmail = !WA_API || (!open && !WA_TEMPLATES);
    const res = byEmail
      ? await emailReminder(supabase, ownerId, lead, text)
      : !to
      ? { ok: false, error: 'teléfono sin prefijo de país' }
      : open
        ? await sendText(to, text)
        : template
          ? await sendTemplate(to, template, reminderParams(lead), template === meetTemplate ? code! : undefined)
          : { ok: false, error: 'la conversación de WhatsApp está cerrada (más de 24 h) y no hay plantilla de recordatorio configurada (WHATSAPP_TEMPLATE_REMINDER)' };
    // Se marca como hecho pase lo que pase: así no se repite cada hora
    await supabase.from('leads').update({ answers: { ...(lead.answers || {}), call_reminder: new Date(lead.call_at).toISOString() }, updated_at: new Date().toISOString() }).eq('id', lead.id);
    if (!res.ok) {
      const meet = lead.answers?.meet?.url ? `\n🎥 ${String(lead.answers.meet.url).replace(/[<>&]/g, '')}` : '';
      await sendTelegram(
        `⚠️ <b>No se ha podido mandar el recordatorio de llamada</b>\n👤 ${String(lead.name).replace(/[<>&]/g, '')}${lead.phone ? ` · ${String(lead.phone).replace(/[<>&]/g, '')}` : ''}\n🗓 ${reminderParams(lead).slice(1).join(' a las ')}${meet}\n📝 ${String(res.error || 'error').replace(/[<>&]/g, '').slice(0, 300)}\nAvísale tú antes de la llamada.`,
        { label: 'Abrir en el panel', url: `${siteOrigin.replace(/\/$/, '')}/portal/calls?open=${lead.id}` },
      ).catch(() => false);
      continue;
    }
    sent++;
    if (byEmail) continue;
    const [, day, time] = reminderParams(lead);
    await saveMessage(supabase, {
      owner_id: ownerId,
      lead_id: lead.id,
      direction: 'out',
      author: open && TOMAS_CHATS ? 'ai' : 'system',
      body: open ? text : `Recordatorio de la llamada del ${day} a las ${time} (plantilla «${template}»)`,
      wa_message_id: (res as any).id,
      status: 'sent',
    });
  }
  return sent;
}
