import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { listAdmissions } from '@/lib/admissionsServer';
import { CONTACT } from '@/lib/bim';
import { BOOKING_TZ } from '@/lib/booking';
import { WA_API } from '@/lib/conversation';
import { docCandidates, sendDocReminder } from '@/lib/docReminders';
import { esc } from '@/lib/emailTemplates';
import { FOLLOWUP_STEPS, gisella } from '@/lib/gisellaSettings';
import { dueNotices, resolveNotice } from '@/lib/installmentsServer';
import { mailerFor, resolveLeadMailer, sendLeadMail } from '@/lib/leadMailer';
import { KIND_LABEL, LEAD_KINDS, type ChannelId, type LeadKind, type OutboxChannel, type OutboxItem } from '@/lib/outbox';
import { waRecipient } from '@/lib/phone';
import { firstName, followupDue, inConversation, isQuietHour, localHour, meetCode, reminderParams, reminderText, templateName } from '@/lib/setter/engine';
import { leadTimeZone } from '@/lib/setter/slots';
import { EXPLORING } from '@/lib/enroll';
import { ONLINE_OPEN, onWaitlist, wantsOnline } from '@/lib/onlineStatus';
import { isValidEmail, isValidUUID } from '@/lib/validation';
import { leadToken } from '@/lib/metaCapi';
import { SITE_URL } from '@/lib/seo';
import { libraryFills } from '@/lib/waLibrary';
import { cleanValue, fillTemplate } from '@/lib/waTemplates';
import { loadTemplates, sendChosenTemplate } from '@/lib/waTemplatesServer';
import { sendText, whatsappConfigured, withinServiceWindow } from '@/lib/whatsappCloud';

const H = 3600000;
const DAY = 24 * H;
const FIELDS = 'id, owner_id, name, phone, email, status, notes, answers, created_at, updated_at, setter_mode, wa_last_inbound_at, setter_followups, contact_attempts, last_contact_at, next_action_at, call_at';
const OPEN = ['new', 'contacted', 'admission', 'call', 'followup'];
/** Con más de esto sin hablar, insistir ya no es un seguimiento. */
const FOLLOWUP_MAX_DAYS = 21;

type Result = { ok: true } | { ok: false; error: string; status: number };
const no = (error: string, status = 409): Result => ({ ok: false, error, status });
const CHANGED = 'Esto ha cambiado mientras tanto. Recarga para ver cómo está.';
const callIso = (l: any) => new Date(l.call_at).toISOString();
const upcoming = (l: any, now: number) => !!l.call_at && Date.parse(l.call_at) > now;
/** Marcas que deja un recordatorio: el de las últimas horas vale también por el del día antes. */
const reminderMarks = (l: any, now: number) => {
  const left = Date.parse(l.call_at) - now;
  return { ...(left > 3 * H ? { call_reminder_day: callIso(l) } : {}), ...(left <= 8 * H ? { call_reminder: callIso(l) } : {}) };
};

/** Su último mensaje se quedó sin respuesta y WhatsApp ya no deja contestarle con texto libre. */
const unanswered = (l: any, now: number) => {
  const at = l.wa_last_inbound_at ? Date.parse(l.wa_last_inbound_at) : 0;
  return at > (l.last_contact_at ? Date.parse(l.last_contact_at) : 0) && !withinServiceWindow(l.wa_last_inbound_at, now) && now - at <= FOLLOWUP_MAX_DAYS * DAY;
};

/** Qué mensaje toca enviarle hoy a esta persona, si toca alguno. */
export function dueKind(l: any, now = Date.now()): 'reminder' | 'followup' | 'first' | null {
  if (!OPEN.includes(l.status) || l.setter_mode === 'off') return null;
  if (upcoming(l, now)) {
    const left = Date.parse(l.call_at) - now;
    // En una conversación activa se la recuerda Gisella (hasta 45 minutos antes, que es su último turno)
    if (inConversation(l, now) && left > 0.75 * H) return null;
    const sent = (k: string) => l.answers?.[k] === callIso(l);
    if (left <= 3 * H) return sent('call_reminder') ? null : 'reminder';
    return left <= 30 * H && !sent('call_reminder_day') && !sent('call_reminder') ? 'reminder' : null;
  }
  if (inConversation(l, now)) return null;
  // Ya sabe que el online no está abierto: no se le insiste (si ha preguntado algo, sí se le contesta)
  if (onWaitlist(l) && !unanswered(l, now)) return null;
  if (!['new', 'contacted', 'followup'].includes(l.status)) return null;
  // Lead nuevo sin contactar: se le dejan 20 minutos por si reserva solo. Quien dijo que solo mira no entra aquí
  if (l.status === 'new' && !l.last_contact_at && !l.call_at && !l.wa_last_inbound_at) {
    const age = now - Date.parse(l.created_at);
    return age >= 20 * 60000 && age <= 10 * DAY && l.answers?.timeline !== EXPLORING ? 'first' : null;
  }
  // Escribió, nadie le contestó y ya han pasado las 24 horas: solo se le puede escribir a mano
  if (unanswered(l, now)) return (l.setter_followups || 0) < FOLLOWUP_STEPS.length ? 'followup' : null;
  if (!l.last_contact_at) return null;
  const last = Date.parse(l.last_contact_at);
  // Llamada pasada sin apuntar: primero hay que decir cómo fue
  if (l.call_at && last < Date.parse(l.call_at)) return null;
  if (now - last > FOLLOWUP_MAX_DAYS * DAY || (l.next_action_at && Date.parse(l.next_action_at) > now)) return null;
  return followupDue(l, now, FOLLOWUP_STEPS) ? 'followup' : null;
}

/** Las plantillas que mejor le van según en qué punto está. `before` gana a la elegida en los ajustes; `after` es por si no hay ninguna. */
export function situation(l: any, kind: LeadKind, now = Date.now()): { before: string[]; after: string[] } {
  const next = upcoming(l, now);
  const called = !!l.call_at && !next && now - Date.parse(l.call_at) < 14 * DAY;
  if (kind === 'reminder') {
    const { tz } = leadTimeZone(l);
    const dayOf = (at: number | string) => new Date(at).toLocaleDateString('en-CA', { timeZone: tz });
    return { before: [...(meetCode(l.answers?.meet?.url) ? ['idesie_llamada_video'] : []), ...(dayOf(l.call_at) === dayOf(now) ? ['idesie_llamada_hoy'] : [])], after: ['idesie_llamada_recordatorio'] };
  }
  if (!ONLINE_OPEN && wantsOnline(l) && !next && kind !== 'missed') return { before: ['idesie_online_espera'], after: [] };
  if (kind === 'missed') return { before: called ? ['idesie_no_asistio'] : [], after: ['idesie_no_contesto'] };
  if (kind === 'first') return { before: [], after: ['idesie_primer_contacto'] };
  // Con la llamada reservada no se le vuelve a ofrecer una
  if (next) return { before: ['idesie_llamada_confirmada', 'idesie_llamada_recordatorio'], after: [] };
  if (unanswered(l, now)) return { before: ['idesie_sin_respuesta'], after: ['idesie_seguimiento'] };
  if (l.status === 'admission') return { before: ['idesie_acceso_portal', 'idesie_documentos'], after: ['idesie_seguimiento'] };
  if (called) return { before: ['idesie_despues_llamada'], after: ['idesie_seguimiento'] };
  if (now - Date.parse(l.last_contact_at || l.created_at) > 30 * DAY) return { before: ['idesie_retomar'], after: [] };
  return { before: (l.setter_followups || 0) >= FOLLOWUP_STEPS.length - 1 ? ['idesie_ultimo_mensaje'] : [], after: ['idesie_seguimiento'] };
}

const TEMPLATE: OutboxChannel = { id: 'template', label: 'Plantilla de Meta', note: 'Sale desde el WhatsApp de admisiones. La cobra Meta.' };

/** El mensaje preparado: texto, asunto y por dónde se le puede mandar. */
export function leadItem(l: any, kind: LeadKind, now = Date.now()): OutboxItem {
  const name = firstName(l.name);
  const hi = `Hola${name ? ` ${name}` : ''}`;
  const interest = l.answers?.needs?.[0] || 'Máster BIM';
  const cfg = gisella();
  const link = CONTACT.bookingUrl;
  let subject = '';
  let text = '';
  let why = '';
  let template = '';
  let params: string[] = [name || 'qué tal'];
  if (kind === 'reminder') {
    params = reminderParams(l);
    const [, day, time] = params;
    subject = `Tu llamada con IDESIE: ${day}, ${time}`;
    text = reminderText(l, now);
    why = `Tiene la llamada el ${day} a las ${time}`;
    template = templateName(cfg.templateReminder, process.env.WHATSAPP_TEMPLATE_REMINDER);
  } else if (kind === 'followup') {
    const days = l.last_contact_at ? Math.max(1, Math.round((now - Date.parse(l.last_contact_at)) / DAY)) : 0;
    subject = '¿Te quedó alguna duda? · IDESIE';
    text = `${hi}, te escribo de admisiones de IDESIE por si te quedó alguna duda sobre ${interest}. Si quieres verlo con nosotros, elige aquí el día y la hora de una llamada de 30 minutos: ${link}`;
    why = days ? `Seguimiento ${Math.min(FOLLOWUP_STEPS.length, (l.setter_followups || 0) + 1)} de ${FOLLOWUP_STEPS.length}. No contesta desde hace ${days} ${days === 1 ? 'día' : 'días'}` : 'Para retomar la conversación';
    template = templateName(cfg.templateFollowup, process.env.WHATSAPP_TEMPLATE_FOLLOWUP);
    if (unanswered(l, now)) {
      why = `Os escribió el ${new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', timeZone: BOOKING_TZ }).format(new Date(l.wa_last_inbound_at))} y se quedó sin respuesta. Mira en su ficha qué preguntaba`;
      subject = 'Sobre tu consulta · IDESIE';
      text = `${hi}, te escribo de admisiones de IDESIE. Perdona que no te hayamos contestado antes. ¿Te sigue interesando ${interest}? Te resuelvo por aquí lo que necesites o, si lo prefieres, elige el día y la hora de una llamada: ${link}`;
    }
  } else if (kind === 'first') {
    subject = 'Hemos recibido tu solicitud · IDESIE';
    text = `${hi}, te escribo de admisiones de IDESIE. Nos dejaste tus datos para informarte sobre ${interest}. ¿Qué te gustaría saber? Si prefieres hablarlo, elige aquí el día y la hora de una llamada: ${link}`;
    why = 'Dejó sus datos en la web';
    params = [name || 'qué tal', interest];
    template = templateName(cfg.templateFirst, process.env.WHATSAPP_TEMPLATE_FIRST);
  } else if (kind === 'free') {
    subject = 'Admisiones de IDESIE';
    why = 'Mensaje tuyo';
  } else {
    subject = 'Te hemos llamado · IDESIE';
    text = `${hi}, te hemos llamado de admisiones de IDESIE y no hemos podido hablar contigo. ¿Cuándo te viene bien? También puedes elegir tú otra hora aquí: ${link}`;
    why = 'Le habéis llamado y no contestó';
    template = cfg.templateMissed;
  }

  // Le interesa el online y aún no está abierto: se le dice, en vez de ofrecerle una llamada para apuntarse
  if (!ONLINE_OPEN && wantsOnline(l) && (kind === 'first' || kind === 'followup')) {
    subject = 'Sobre el Máster BIM Online · IDESIE';
    text = `${hi}, te escribo de admisiones de IDESIE por el Máster BIM Online. Todavía no está abierto. Te apuntamos en la lista y te avisamos en cuanto abra. Si puedes venir a Madrid, el presencial sí tiene la inscripción abierta: ${SITE_URL}/masters/mbim`;
    why = `${why}. Le interesa el online, que aún no está abierto`;
    template = '';
  }

  const to = waRecipient(l.phone);
  const api = WA_API && whatsappConfigured() && !!to;
  const open = withinServiceWindow(l.wa_last_inbound_at, now);
  const code = upcoming(l, now) ? meetCode(l.answers?.meet?.url) : null;
  const meetTemplate = templateName(cfg.templateReminderMeet, process.env.WHATSAPP_TEMPLATE_REMINDER_MEET);
  const channels = [
    api && open && { id: 'wa', label: 'WhatsApp de admisiones', note: 'Gratis: os ha escrito en las últimas 24 horas.' },
    api && !open && TEMPLATE,
    isValidEmail(l.email || '') && { id: 'email', label: 'Email', note: `Le llega a ${l.email}.` },
    to && { id: 'phone', label: 'Mi WhatsApp', note: 'Gratis: se abre tu WhatsApp con el texto puesto y lo envías desde tu número. Aquí queda apuntado.' },
    // Con la conversación abierta sigue disponible, pero la última: el texto libre es gratis
    api && open && TEMPLATE,
  ].filter(Boolean) as OutboxChannel[];

  const tz = leadTimeZone(l).tz;
  const suggested = (kind === 'reminder' && code && meetTemplate) || template || null;
  const fit = situation(l, kind, now);
  const [, day, time] = l.call_at ? reminderParams(l) : [];
  return {
    id: `${kind}:${l.id}`, kind, name: l.name || l.phone || 'Sin nombre', leadId: l.id, why, subject, text, channels,
    warn: inConversation(l, now) ? 'Gisella está hablando con esta persona. No hace falta que le escribas.' : isQuietHour(tz, now) ? `En su país son las ${localHour(tz, now)} h. Mejor por email o más tarde.` : null,
    template: api ? {
      suggested, values: params, meetCode: code,
      order: [...fit.before, ...(suggested ? [suggested] : []), ...fit.after],
      fills: libraryFills({ name: name || 'qué tal', interest, day, time }),
      manage: upcoming(l, now) ? `${l.id}?t=${leadToken(l.id)}` : null,
    } : null,
    waUrl: to ? `https://wa.me/${to}` : null,
    rev: [l.last_contact_at, l.wa_last_inbound_at, l.call_at, l.answers?.call_reminder_day, l.answers?.call_reminder].map((x) => x || '').join('|'),
  };
}

const studentItem = (o: Pick<OutboxItem, 'id' | 'kind' | 'name' | 'leadId' | 'why' | 'rev'>, email: string, mail: { subject: string; text: string }): OutboxItem => ({
  ...o, subject: mail.subject, text: mail.text, warn: null, template: null, waUrl: null, channels: [{ id: 'email', label: 'Email', note: `Le llega a ${email}.` }],
});

/** Todo lo que toca enviar ahora, lo más urgente primero. `failed` si alguna parte no se ha podido mirar. */
export async function listOutbox(ownerId: string, site: string, now = Date.now()): Promise<{ items: OutboxItem[]; failed: boolean }> {
  const rank = (k: string) => ['reminder', 'first', 'followup'].indexOf(k);
  const leads = async () => {
    const { data, error } = await supabaseAdmin.from('leads').select(FIELDS).eq('owner_id', ownerId).in('status', OPEN);
    if (error) throw new Error(error.message);
    return (data || [])
      .map((l: any) => ({ l, kind: dueKind(l, now) }))
      .filter((x) => x.kind)
      .sort((a, b) => (a.kind === b.kind ? (a.kind === 'reminder' ? Date.parse(a.l.call_at) - Date.parse(b.l.call_at) : Date.parse(b.l.last_contact_at || b.l.created_at) - Date.parse(a.l.last_contact_at || a.l.created_at)) : rank(a.kind!) - rank(b.kind!)))
      .map(({ l, kind }) => leadItem(l, kind!, now))
      .filter((i) => i.channels.length > 0);
  };
  const quotas = async () => (await dueNotices(ownerId, site, new Date(now))).map((n) => studentItem({ id: `quota:${n.installment.id}`, kind: 'quota', name: `${n.plan.firstName} ${n.plan.lastName}`.trim(), leadId: null, why: n.mail.subject, rev: String(n.installment.lastNotice) }, n.plan.email, n.mail));
  const docs = async () => docCandidates((await listAdmissions(ownerId)).applications, ownerId, site, now).then((rows) => rows.map((r) => studentItem({ id: `docs:${r.app.id}`, kind: 'docs', name: r.app.name, leadId: r.app.leadId, why: r.app.status === 'needs_changes' ? 'Tiene algo que corregir en su solicitud' : `Le faltan documentos: lleva ${r.app.docs.uploaded} de ${r.app.docs.required}`, rev: String(r.count) }, r.app.email, r.mail)));
  const parts = await Promise.allSettled([leads(), quotas(), docs()]);
  for (const p of parts) if (p.status === 'rejected') console.error('Por enviar:', p.reason);
  const [a, b, c] = parts.map((p) => (p.status === 'fulfilled' ? p.value : []));
  const reminders = a.filter((i) => i.kind === 'reminder');
  return { items: [...reminders, ...b, ...a.filter((i) => i.kind !== 'reminder'), ...c], failed: parts.some((p) => p.status === 'rejected') };
}

const loadLead = async (ownerId: string, id: string) => (await supabaseAdmin.from('leads').select(FIELDS).eq('id', id).eq('owner_id', ownerId).maybeSingle()).data as any;

/** Los mensajes que se le pueden mandar a una persona cuando quiera el equipo; primero el que toca. */
export async function leadMessages(ownerId: string, id: string, now = Date.now()): Promise<OutboxItem[] | null> {
  const l = await loadLead(ownerId, id);
  if (!l) return null;
  const due = dueKind(l, now) ?? (upcoming(l, now) ? 'reminder' : l.last_contact_at ? 'followup' : 'first');
  return LEAD_KINDS.filter((k) => k !== 'reminder' || upcoming(l, now)).sort((a, b) => Number(b === due) - Number(a === due)).map((k) => leadItem(l, k, now));
}

/** Texto escrito a mano a HTML: párrafos y enlaces que se pueden pulsar. */
export const toHtml = (text: string) =>
  text.split(/\n{2,}/).map((p) => `<p>${esc(p).replace(/https?:\/\/[^\s<]+[^\s<.,;:)]/g, (u) => `<a href="${u}">${u}</a>`).replace(/\n/g, '<br>')}</p>`).join('');

export interface OutboxAction { id: string; rev: string; skip?: boolean; channel?: ChannelId; subject?: string; text?: string; template?: { name: string; language: string; values: string[]; link: string } }

/** Envía (o descarta) un mensaje. Se apunta antes de enviar y se deshace si falla: nunca sale dos veces. */
export async function runOutbox(ownerId: string, a: OutboxAction, site: string, now = Date.now()): Promise<Result> {
  const [kind, id] = a.id.split(':');
  if (!isValidUUID(id || '')) return no('Mensaje no válido', 400);
  const text = (a.text || '').trim().slice(0, 4000);
  const subject = (a.subject || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 200);
  if (!a.skip && a.channel !== 'template' && !text) return no('Escribe el mensaje.', 400);
  if (!a.skip && a.channel === 'email' && !subject) return no('Escribe el asunto.', 400);

  if (kind === 'quota' || kind === 'docs') {
    if (!a.skip && a.channel !== 'email') return no('Este aviso solo sale por email.', 400);
    const mail = a.skip ? null : { subject, text, html: toHtml(text) };
    const r = kind === 'quota' ? await resolveNotice(ownerId, id, Number(a.rev), mail, site, new Date(now)) : await sendDocReminder(ownerId, id, Number(a.rev), mail, site, now);
    return r === 'ok' ? { ok: true } : r === 'changed' ? no(CHANGED) : no('No se ha podido enviar el email. Inténtalo de nuevo.', 502);
  }
  if (!LEAD_KINDS.includes(kind as LeadKind)) return no('Mensaje no válido', 400);

  const l = await loadLead(ownerId, id);
  if (!l) return no('No encontramos a esta persona.', 404);
  if (kind === 'reminder' && !upcoming(l, now)) return no('Esa llamada ya ha pasado o se ha cancelado.');
  const item = leadItem(l, kind as LeadKind, now);
  if (item.rev !== a.rev) return no(CHANGED);
  const channel = item.channels.find((c) => c.id === a.channel);
  if (!a.skip && !channel) return no('Ya no se le puede escribir por ahí. Recarga y elige otra forma.');

  // La plantilla se comprueba con Meta antes de apuntar nada
  const tpl = !a.skip && a.channel === 'template' ? (await loadTemplates()).templates.find((t) => t.name === a.template?.name && t.language === a.template?.language) : undefined;
  const values = (a.template?.values || []).map(cleanValue);
  const link = cleanValue(a.template?.link || '');
  if (!a.skip && a.channel === 'template') {
    if (!tpl) return no('Esa plantilla ya no está aprobada en Meta. Elige otra.');
    if (values.length !== tpl.vars.length || values.some((v) => !v)) return no('Rellena todos los huecos de la plantilla.', 400);
    if (tpl.link && !link) return no('Esta plantilla lleva un enlace y falta por poner.', 400);
  }

  const iso = new Date(now).toISOString();
  const n = l.setter_followups || 0;
  const step = kind === 'followup' ? Math.min(FOLLOWUP_STEPS.length, n + 1) : n;
  const change: Record<string, unknown> = { updated_at: iso };
  if (kind === 'reminder') change.answers = { ...(l.answers || {}), ...reminderMarks(l, now) };
  else if (a.skip) change.setter_followups = FOLLOWUP_STEPS.length;
  else {
    const wait = step < FOLLOWUP_STEPS.length ? FOLLOWUP_STEPS[step] - (step ? FOLLOWUP_STEPS[step - 1] : 0) : 7;
    Object.assign(change, { last_contact_at: iso, contact_attempts: (l.contact_attempts || 0) + 1, setter_followups: step, next_action_at: new Date(now + wait * DAY).toISOString() }, l.status === 'new' ? { status: 'contacted' } : {});
  }
  if (channel && (channel.id === 'email' || channel.id === 'phone')) {
    const line = `[${new Date(now).toLocaleString('es-ES', { timeZone: BOOKING_TZ, dateStyle: 'short', timeStyle: 'short' })}] ${KIND_LABEL[item.kind]}: enviado por ${channel.id === 'email' ? 'email' : 'WhatsApp desde el móvil'}`;
    change.notes = l.notes ? `${l.notes}\n${line}` : line;
  }
  // Avisado de que el online no está abierto: queda en la lista de espera
  if (!a.skip && !ONLINE_OPEN && wantsOnline(l) && (kind === 'first' || kind === 'followup')) Object.assign(change, { answers: { ...(l.answers || {}), waitlist: 'online' }, next_action_at: null });
  const { data: mine } = await supabaseAdmin.from('leads').update(change).eq('id', l.id).eq('updated_at', l.updated_at).select('id');
  if (!mine?.length) return no(CHANGED);
  if (a.skip || a.channel === 'phone') return { ok: true };

  const undo = async (why: string): Promise<Result> => {
    await supabaseAdmin.from('leads').update(Object.fromEntries(Object.keys(change).map((k) => [k, l[k] ?? null]))).eq('id', l.id).eq('updated_at', iso);
    return no(`No se ha enviado: ${why}`, 502);
  };
  if (a.channel === 'email') {
    try {
      const mailer = await resolveLeadMailer(supabaseAdmin, ownerId);
      if (!mailer) return undo('el correo no está configurado');
      const body = `${text}\n\nSi prefieres que no te escribamos más, responde a este correo.\n\nAdmisiones · IDESIE`;
      await sendLeadMail(mailerFor(mailer, l.email), { subject, text: body, html: toHtml(body), replyTo: mailer.to.split(',')[0].trim(), idempotencyKey: `outbox-${a.id}-${now}` });
      return { ok: true };
    } catch (e) {
      return undo(e instanceof Error ? e.message : 'fallo del correo');
    }
  }
  const to = waRecipient(l.phone)!;
  let body = text;
  let res: { ok: boolean; id?: string; error?: string };
  if (a.channel === 'wa') res = await sendText(to, text);
  else {
    const sent = fillTemplate(tpl!, values) || `${KIND_LABEL[item.kind]}: ${values.join(', ')}`;
    body = `${sent}${tpl!.link ? `\n${tpl!.link.url.replace(/\{\{\s*\w+\s*\}\}/, link)}` : ''}\n\n(plantilla «${tpl!.name}»)`;
    res = await sendChosenTemplate(to, tpl!, values, link);
  }
  if (!res.ok) return undo(res.error || 'WhatsApp no lo ha aceptado');
  await supabaseAdmin.from('wa_messages').insert({ owner_id: ownerId, lead_id: l.id, direction: 'out', author: 'human', body, wa_message_id: res.id, status: 'sent' });
  return { ok: true };
}
