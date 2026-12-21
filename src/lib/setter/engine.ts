/**
 * El motor del setter: une WhatsApp, el CRM y la IA.
 *  - startConversation: primer mensaje (plantilla aprobada) en cuanto entra un lead con teléfono.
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

const LEAD_FIELDS = 'id, owner_id, name, phone, email, status, notes, answers, message, created_at, setter_mode, wa_last_inbound_at, setter_followups, contact_attempts, last_contact_at, call_at';
const OPEN = ['new', 'contacted', 'admission', 'call', 'followup'];
/** Días (desde el último mensaje nuestro sin respuesta) para cada recordatorio. */
export const FOLLOWUP_DAYS = [1, 3, 7];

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

/** Deja en la conversación del CRM por qué Tomás no ha contestado, para que no falle en silencio. */
export async function noteNoReply(supabase: SupabaseClient, leadId: string, why: string, siteOrigin?: string): Promise<void> {
  const { data: lead } = await supabase.from('leads').select('owner_id, name, phone').eq('id', leadId).maybeSingle();
  if (!lead) return;
  await saveMessage(supabase, { owner_id: lead.owner_id, lead_id: leadId, direction: 'out', author: 'ai', body: `Tomás no ha contestado a este mensaje.\n\n[No enviado: ${why.slice(0, 300)}]`, status: 'failed' });
  if (siteOrigin) await notifyTomasFailed(siteOrigin, { id: leadId, name: lead.name, phone: lead.phone }, why).catch(() => false);
}

async function history(supabase: SupabaseClient, leadId: string): Promise<SetterMessage[]> {
  // Lo que no llegó a enviarse (status «failed») la persona no lo ha visto: Tomás tampoco debe darlo por dicho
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
  await supabase.from('leads').update({ ...contactUpdate(lead), ...(lead.status === 'new' ? { status: 'contacted' } : {}) }).eq('id', lead.id);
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
  await supabase.from('leads').update({ wa_last_inbound_at: now, setter_followups: 0, updated_at: new Date().toISOString() }).eq('id', lead.id);
  lead.wa_last_inbound_at = now;
  return { lead, isNew, created };
}

/** La IA contesta, salvo que una persona haya tomado la conversación o haya llegado otro mensaje justo después. */
export async function replyIfAi(supabase: SupabaseClient, leadId: string, triggeredByWaId: string, siteOrigin: string): Promise<{ replied: boolean; reason?: string }> {
  if (!setterEnabled()) return { replied: false, reason: 'setter apagado' };
  const { data: lead } = await supabase.from('leads').select(LEAD_FIELDS).eq('id', leadId).maybeSingle();
  if (!lead || lead.setter_mode !== 'ai') return { replied: false, reason: 'lo lleva una persona' };
  // Si la persona manda varios mensajes seguidos, contesta solo al último (todos van en el historial)
  const { data: last } = await supabase.from('wa_messages').select('wa_message_id').eq('lead_id', leadId).eq('direction', 'in').order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (last?.wa_message_id && last.wa_message_id !== triggeredByWaId) return { replied: false, reason: 'hay un mensaje más reciente' };
  const to = waRecipient(lead.phone);
  if (!to || !withinServiceWindow(lead.wa_last_inbound_at)) return { replied: false, reason: 'fuera de la ventana de 24 h' };

  const past = await history(supabase, leadId);
  const { reply, handoff, handoffReason } = await setterTurn(supabase, lead as SetterLead, past, siteOrigin);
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

/** Primer contacto pendiente: lead de Tomás que aún no ha recibido nada (entró cuando no había plantilla o falló el envío). */
export const PENDING_MAX_DAYS = 10;
export function awaitingFirstContact(
  lead: { setter_mode?: string | null; status?: string | null; contact_attempts?: number | null; last_contact_at?: string | null; wa_last_inbound_at?: string | null; created_at?: string | null; call_at?: string | null },
  now = Date.now(),
): boolean {
  if (lead.setter_mode !== 'ai' || lead.status !== 'new' || lead.call_at) return false;
  if ((lead.contact_attempts || 0) > 0 || lead.last_contact_at || lead.wa_last_inbound_at) return false;
  return !lead.created_at || now - new Date(lead.created_at).getTime() <= PENDING_MAX_DAYS * 86400000;
}

/** Manda el primer mensaje a todos los que esperan a Tomás (hasta `limit`). Devuelve cuántos se han enviado. */
export async function runPendingFirstContacts(supabase: SupabaseClient, ownerId: string, limit = 25): Promise<number> {
  if (!setterEnabled() || !process.env.WHATSAPP_TEMPLATE_FIRST?.trim()) return 0;
  const { data } = await supabase.from('leads').select(LEAD_FIELDS).eq('owner_id', ownerId).eq('setter_mode', 'ai').eq('status', 'new').order('created_at', { ascending: true });
  let sent = 0;
  for (const lead of (data || []).filter((l: any) => awaitingFirstContact(l)).slice(0, limit)) {
    const r = await startConversation(supabase, lead.id).catch(() => ({ sent: false }));
    if (r.sent) sent++;
  }
  return sent;
}

/** Horas sin respuesta antes de que Tomás retome una conversación abierta (dentro de las 24 h de WhatsApp). */
export const NUDGE_AFTER_H = 4;

/**
 * Qué le toca a un lead que no contesta:
 *  - nada si ya tiene llamada reservada (no se le insiste);
 *  - «ai»: ya ha hablado con nosotros y la ventana de 24 h sigue abierta → Tomás le escribe un mensaje propio (gratis);
 *  - «template»: le toca recordatorio por días (1, 3 y 7) con la plantilla de seguimiento.
 */
export function nextNudge(
  lead: { setter_followups?: number | null; last_contact_at?: string | null; wa_last_inbound_at?: string | null; call_at?: string | null },
  now = Date.now(),
): 'ai' | 'template' | null {
  if (lead.call_at) return null;
  if (!lead.last_contact_at) return null;
  const lastOut = new Date(lead.last_contact_at).getTime();
  const lastIn = lead.wa_last_inbound_at ? new Date(lead.wa_last_inbound_at).getTime() : 0;
  if (lastIn > lastOut) return null; // ya contestó: le toca a Tomás, no un recordatorio
  if (lastIn && (lead.setter_followups || 0) === 0 && now - lastIn < 23 * 3600000 && now - lastOut >= NUDGE_AFTER_H * 3600000) return 'ai';
  return followupDue(lead, now) ? 'template' : null;
}

const NUDGE_PROMPT =
  '[Contexto interno, no es un mensaje de la persona] La persona no ha contestado a tu último mensaje desde hace unas horas y aún no ha reservado la llamada. Escríbele un único mensaje corto y natural para retomar la conversación donde se quedó (sin repetir lo que ya le dijiste y sin presionar). Si ya le habías propuesto la llamada, pregúntale de forma sencilla si le encaja alguna hora o prefiere otro día (mira ver_huecos si hace falta); si aún no tocaba, sigue la conversación con una pregunta. Si no tiene sentido escribirle (se despidió, dijo que no le interesa o que lo pensaría con calma), responde [SIN_RESPUESTA].';

/** Recordatorios del día (los lanza la tarea diaria). Devuelve cuántos se han enviado. */
export async function runFollowups(supabase: SupabaseClient, ownerId: string, siteOrigin = ''): Promise<number> {
  const template = process.env.WHATSAPP_TEMPLATE_FOLLOWUP?.trim();
  if (!setterEnabled()) return 0;
  const { data } = await supabase.from('leads').select(LEAD_FIELDS).eq('owner_id', ownerId).eq('setter_mode', 'ai').in('status', ['new', 'contacted', 'followup']);
  let sent = 0;
  for (const lead of data || []) {
    const kind = nextNudge(lead);
    if (!kind) continue;
    const to = waRecipient(lead.phone);
    if (!to) continue;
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
  return sent;
}

/* ── Recordatorio de la llamada (plantilla de Utilidad WHATSAPP_TEMPLATE_REMINDER) ── */

/** Se manda en la tarea de la mañana para las llamadas de las próximas 2 a 30 horas, una vez por llamada. */
export const REMINDER_WINDOW_H = { from: 2, to: 30 };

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

export async function runCallReminders(supabase: SupabaseClient, ownerId: string, siteOrigin: string, now = Date.now()): Promise<number> {
  const template = process.env.WHATSAPP_TEMPLATE_REMINDER?.trim();
  if (!whatsappConfigured() || !template) return 0;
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
    const res = to ? await sendTemplate(to, template, reminderParams(lead)) : { ok: false, error: 'teléfono sin prefijo de país' };
    if (!res.ok) {
      await sendTelegram(
        `⚠️ <b>No se ha podido mandar el recordatorio de llamada</b>\n👤 ${String(lead.name).replace(/[<>&]/g, '')}${lead.phone ? ` · ${String(lead.phone).replace(/[<>&]/g, '')}` : ''}\n📝 ${String(res.error || 'error').replace(/[<>&]/g, '').slice(0, 300)}\nAvísale tú antes de la llamada.`,
        { label: 'Abrir en el panel', url: `${siteOrigin.replace(/\/$/, '')}/portal/calls?open=${lead.id}` },
      ).catch(() => false);
      continue;
    }
    const [, day, time] = reminderParams(lead);
    await saveMessage(supabase, { owner_id: ownerId, lead_id: lead.id, direction: 'out', author: 'system', body: `Recordatorio de la llamada del ${day} a las ${time} (plantilla «${template}»)`, wa_message_id: (res as any).id, status: 'sent' });
    await supabase.from('leads').update({ answers: { ...(lead.answers || {}), call_reminder: new Date(lead.call_at).toISOString() }, updated_at: new Date().toISOString() }).eq('id', lead.id);
    sent++;
  }
  return sent;
}
