/**
 * Reservar, cambiar y cancelar la llamada con admisiones, y los avisos que salen de ello. Lo usan la página
 * pública de reserva (/llamada/…) y Gisella por WhatsApp, para que ambos guarden lo mismo y avisen igual.
 */
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { leadToken } from '@/lib/metaCapi';
import { sendTelegram } from '@/lib/telegram';
import { BOOKING_TZ, buildIcs, countryShortName, formatCallDate, formatCallTime, formatDateIn, formatTimeIn, type BookingCountry } from '@/lib/booking';
import { currentFreeSlots, manageCallUrl } from '@/lib/bookingServer';
import { mailerFor, resolveLeadMailer, sendLeadMail } from '@/lib/leadMailer';
import { callBookedEmail, leadEmail } from '@/lib/emailTemplates';
import { CONTACT } from '@/lib/bim';
import { deleteMeetEvent, isMeetInfo, upsertMeetEvent } from '@/lib/googleMeet';

/** Marca de las videollamadas que ha creado Calendly (no son eventos de nuestra conexión con Google). */
export const CALENDLY_MEET = 'calendly';

export type BookingLead = {
  id: string;
  owner_id: string;
  name: string;
  email: string | null;
  phone: string | null;
  company: string | null;
  message: string;
  status: string;
  notes: string | null;
  call_at: string | null;
  answers: any;
  source: string;
  kind?: string;
};

export const BOOKING_LEAD_FIELDS = 'id, owner_id, name, email, phone, company, message, status, notes, call_at, answers, source, kind';

/** Quién hace el cambio: la persona desde la web, Gisella por WhatsApp o el equipo desde el CRM. Sale en la nota y en el aviso. */
export type BookingActor = 'web' | 'tomas' | 'team' | 'calendly';

const plain = (v: unknown) => String(v ?? '').replace(/[<>&]/g, '');
export const stampNow = () => new Date().toLocaleString('es-ES', { timeZone: BOOKING_TZ, dateStyle: 'short', timeStyle: 'short' });
export const madridLabel = (iso: string | Date) => `${formatCallDate(iso)} · ${formatCallTime(iso)}`;

function interestOf(l: BookingLead): string | null {
  const need = l.answers?.needs?.[0];
  if (typeof need === 'string' && need) return need;
  const m = /^Interés:\s*(.+)$/m.exec(l.message || '');
  return m ? m[1].trim() : null;
}

export type SaveBookingResult = { ok: true; mode: 'booked' | 'moved' | 'same'; meetUrl?: string | null } | { ok: false; code: 'slot_taken' | 'closed' | 'error'; message: string };

/**
 * Guarda la llamada si la hora sigue libre. No avisa: eso lo hace `notifyBooking`, después.
 * El índice único sobre call_at protege de dos reservas a la vez en la misma hora.
 */
export async function saveBooking(
  l: BookingLead,
  at: Date,
  opts: { tz: string; country: BookingCountry | undefined; actor: BookingActor; site?: string }
): Promise<SaveBookingResult> {
  if (l.status === 'lost') return { ok: false, code: 'closed', message: 'Esta solicitud está cerrada.' };
  if (l.call_at && new Date(l.call_at).getTime() === at.getTime()) return { ok: true, mode: 'same', meetUrl: isMeetInfo(l.answers?.meet) ? l.answers.meet.url : null };

  const free = await currentFreeSlots(l.owner_id, l.id);
  if (!free.includes(at.toISOString())) return { ok: false, code: 'slot_taken', message: 'Esa hora ya no está libre.' };

  const { tz, country, actor } = opts;
  const prevAt = l.call_at;
  const mode: 'booked' | 'moved' = prevAt ? 'moved' : 'booked';
  const where = actor === 'tomas' ? 'con Gisella por WhatsApp' : actor === 'team' ? 'el equipo desde el CRM' : 'desde la web';
  const local = tz !== BOOKING_TZ ? `, ${formatTimeIn(at, tz)} en ${countryShortName(country) || tz}` : '';
  const note = actor === 'team' ? `[${stampNow()}] El equipo ha ${prevAt ? `cambiado la llamada de ${madridLabel(prevAt)} a` : 'reservado la llamada:'} ${madridLabel(at)} (hora de Madrid)${local}.` : prevAt
    ? `[${stampNow()}] Ha cambiado su llamada ${where} de ${madridLabel(prevAt)} a ${madridLabel(at)} (hora de Madrid)${local}.`
    : `[${stampNow()}] Ha reservado su llamada ${where}: ${madridLabel(at)} (hora de Madrid)${local}.`;

  const update: Record<string, unknown> = {
    call_at: at.toISOString(),
    notes: l.notes ? `${l.notes}\n${note}` : note,
    answers: { ...(l.answers || {}), booking: { tz, country: country?.code || null, by: actor } },
    next_action_at: at.toISOString(),
    updated_at: new Date().toISOString(),
  };
  // En CRM → Llamadas una llamada está pendiente mientras no se marque hecha (pasa a «Llamada»). Si ya tenía una
  // llamada anterior hecha y reserva otra, vuelve a «Nuevo» para que la nueva aparezca; el resto de etapas se respetan.
  if (l.status === 'call') update.status = 'new';

  const { error } = await supabaseAdmin.from('leads').update(update).eq('id', l.id);
  if (error) {
    if ((error as { code?: string }).code === '23505') return { ok: false, code: 'slot_taken', message: 'Esa hora se acaba de ocupar.' };
    console.error('booking: could not save', error);
    return { ok: false, code: 'error', message: 'No se pudo guardar.' };
  }
  l.notes = update.notes as string;
  l.answers = update.answers;
  if (update.status) l.status = update.status as string;

  // Videollamada de Google Meet (si el equipo ha conectado su cuenta). Si falla, la reserva sigue valiendo.
  const prevMeet = isMeetInfo(l.answers?.meet) ? l.answers.meet : null;
  const meet = await upsertMeetEvent(l.owner_id, l, at, prevMeet, opts.site || '').catch(() => null);
  if (meet) {
    l.answers = { ...(l.answers || {}), meet };
    await supabaseAdmin.from('leads').update({ answers: l.answers }).eq('id', l.id);
  }
  return { ok: true, mode, meetUrl: meet?.url || null };
}

/** Al cancelar la llamada se borra también su evento de Calendar. */
export async function dropMeet(l: BookingLead): Promise<void> {
  const meet = isMeetInfo(l.answers?.meet) ? l.answers.meet : null;
  if (!meet) return;
  // La videollamada de una reserva de Calendly la crea y la borra Calendly
  if (meet.event_id === CALENDLY_MEET) return;
  await deleteMeetEvent(l.owner_id, meet.event_id).catch(() => undefined);
  const answers = { ...(l.answers || {}) };
  delete answers.meet;
  l.answers = answers;
  await supabaseAdmin.from('leads').update({ answers }).eq('id', l.id);
}

/** Avisos a la persona (confirmación con .ics) y a admisiones (email + Telegram). Nunca bloquean la reserva. */
export async function notifyBooking(
  site: string,
  l: BookingLead,
  mode: 'booked' | 'moved' | 'cancelled',
  at: Date | null,
  prevAt: string | null,
  tz: string,
  countryName: string | null,
  actor: BookingActor = 'web'
) {
  site = site.replace(/\/$/, '');
  const manageUrl = manageCallUrl(site, l.id, leadToken(l.id));
  const panelUrl = `${site}/portal/calls?open=${l.id}`;
  const interest = interestOf(l);
  const meetUrl = mode !== 'cancelled' && isMeetInfo(l.answers?.meet) ? l.answers.meet.url : null;

  const by = actor === 'tomas' ? ' por Gisella' : actor === 'team' ? ' desde el CRM' : actor === 'calendly' ? ' en Calendly' : '';
  const head = mode === 'cancelled' ? '❌ <b>Llamada cancelada</b>' : mode === 'moved' ? `🔁 <b>Llamada cambiada${by}</b>` : `📅 <b>Llamada reservada${by}</b>`;
  const localTime = at && tz !== BOOKING_TZ ? ` (en ${plain(countryName || tz)}: ${formatTimeIn(at, tz)})` : '';
  await sendTelegram(
    [
      head,
      at ? `🗓 <b>${plain(madridLabel(at))}</b> hora de Madrid${localTime}` : '',
      prevAt ? `↩️ Antes: ${plain(madridLabel(prevAt))}` : '',
      `👤 ${plain(l.name)}`,
      l.phone ? `📱 ${plain(l.phone)}` : '',
      l.email ? `✉️ ${plain(l.email)}` : '',
      interest ? `🎓 ${plain(interest)}` : '',
      meetUrl ? `🎥 Google Meet: ${plain(meetUrl)}` : '',
    ]
      .filter(Boolean)
      .join('\n'),
    { label: 'Abrir en el panel', url: panelUrl }
  );

  const mailer = await resolveLeadMailer(supabaseAdmin, l.owner_id).catch(() => null);
  if (!mailer) return;

  if (mode !== 'cancelled' && at) {
    try {
      const mail = leadEmail(
        { name: l.name, email: l.email, phone: l.phone, company: l.company, message: l.message, kind: 'call', source: l.source as any, callAt: at, answers: l.answers },
        { panelUrl }
      );
      await sendLeadMail(mailer, { ...mail, replyTo: l.email || undefined, idempotencyKey: `call-${l.id}-${at.getTime()}` });
    } catch (e) {
      console.error('booking: admissions email failed', e);
    }
  }

  // Con Calendly la confirmación, el cambio y la cancelación se los manda Calendly: aquí no se repite
  if (l.email && actor !== 'calendly') {
    try {
      const waText = `Hola, soy ${l.name}. Tengo una llamada con admisiones${at ? ` el ${formatDateIn(at, tz).toLowerCase()} a las ${formatTimeIn(at, tz)}` : ''} y quería comentaros algo.`;
      const mail = callBookedEmail({
        name: l.name,
        at: at || new Date(prevAt || Date.now()),
        tz,
        countryName,
        interest,
        manageUrl,
        whatsappUrl: `${CONTACT.whatsappHref}?text=${encodeURIComponent(waText)}`,
        mode,
        meetUrl,
      });
      const attachments =
        mode !== 'cancelled' && at
          ? [
              {
                filename: 'llamada-idesie.ics',
                contentType: 'text/calendar; charset=utf-8; method=PUBLISH',
                content: Buffer.from(
                  buildIcs({
                    uid: `call-${l.id}@idesie.com`,
                    start: at,
                    title: 'Llamada con admisiones de IDESIE',
                    description: meetUrl
                      ? `Videollamada por Google Meet: ${meetUrl}\nCambiar o cancelar: ${manageUrl}`
                      : `Te llamamos al ${l.phone || 'teléfono que nos diste'}. Cambiar o cancelar: ${manageUrl}`,
                    location: meetUrl || undefined,
                  })
                ).toString('base64'),
              },
            ]
          : undefined;
      const replyTo = process.env.LEAD_REPLY_TO?.trim() || CONTACT.email;
      await sendLeadMail(mailerFor(mailer, l.email), { ...mail, replyTo, attachments, idempotencyKey: `call-ack-${l.id}-${mode}-${at?.getTime() ?? 'x'}` });
    } catch (e) {
      console.error('booking: confirmation email failed', e);
    }
  }
}
