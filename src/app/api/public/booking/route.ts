import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { checkRateLimit } from '@/lib/validation';
import { getClientIp, isBlocked, reportSuspicious } from '@/lib/security';
import { leadToken, sendCapiEvent, validLeadToken } from '@/lib/metaCapi';
import { sendTelegram } from '@/lib/telegram';
import { BOOKING_TZ, buildIcs, countryByCode, countryShortName, formatCallDate, formatCallTime, formatDateIn, formatTimeIn, isValidTz } from '@/lib/booking';
import { currentFreeSlots, manageCallUrl } from '@/lib/bookingServer';
import { mailerFor, resolveLeadMailer, sendLeadMail } from '@/lib/leadMailer';
import { callBookedEmail, leadEmail } from '@/lib/emailTemplates';
import { CONTACT } from '@/lib/bim';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const plain = (v: unknown) => String(v ?? '').replace(/[<>&]/g, '');

type LeadRow = {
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
  source: 'website' | 'landing';
  kind: 'call' | 'proposal';
};

/** Comprueba la firma del enlace y devuelve el lead. Quien no tiene la firma no puede tocar la llamada de otro. */
async function authorizedLead(req: NextRequest, body: any): Promise<{ lead: LeadRow } | { error: NextResponse }> {
  const ip = getClientIp(req.headers);
  if (await isBlocked(ip)) return { error: NextResponse.json({ error: 'No disponible' }, { status: 403 }) };
  if (!checkRateLimit(`booking:${ip}`, 10, 60 * 1000).allowed) {
    await reportSuspicious({ ip, kind: 'rate_limited', path: req.nextUrl?.pathname, userAgent: req.headers.get('user-agent') });
    return { error: NextResponse.json({ error: 'Demasiados intentos. Espera un momento.' }, { status: 429 }) };
  }
  const id = typeof body?.id === 'string' && UUID_RE.test(body.id) ? body.id : null;
  if (!id || !validLeadToken(id, body?.token)) return { error: NextResponse.json({ error: 'Enlace no válido' }, { status: 403 }) };
  const { data } = await supabaseAdmin
    .from('leads')
    .select('id, owner_id, name, email, phone, company, message, status, notes, call_at, answers, source, kind')
    .eq('id', id)
    .maybeSingle();
  if (!data) return { error: NextResponse.json({ error: 'No encontrado' }, { status: 404 }) };
  return { lead: data as LeadRow };
}

const stampNow = () => new Date().toLocaleString('es-ES', { timeZone: BOOKING_TZ, dateStyle: 'short', timeStyle: 'short' });
const madridLabel = (iso: string | Date) => `${formatCallDate(iso)} · ${formatCallTime(iso)}`;
const siteOriginOf = (req: NextRequest) => (process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin).replace(/\/$/, '');

function interestOf(l: LeadRow): string | null {
  const need = l.answers?.needs?.[0];
  if (typeof need === 'string' && need) return need;
  const m = /^Interés:\s*(.+)$/m.exec(l.message || '');
  return m ? m[1].trim() : null;
}

/** Avisos a la persona (confirmación con .ics) y a admisiones (email + Telegram). Nunca bloquean la reserva. */
async function notify(req: NextRequest, l: LeadRow, mode: 'booked' | 'moved' | 'cancelled', at: Date | null, prevAt: string | null, tz: string, countryName: string | null) {
  const site = siteOriginOf(req);
  const manageUrl = manageCallUrl(site, l.id, leadToken(l.id));
  const panelUrl = `${site}/portal/calls?open=${l.id}`;
  const interest = interestOf(l);

  const head = mode === 'cancelled' ? '❌ <b>Llamada cancelada</b>' : mode === 'moved' ? '🔁 <b>Llamada cambiada</b>' : '📅 <b>Llamada reservada</b>';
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
        { name: l.name, email: l.email, phone: l.phone, company: l.company, message: l.message, kind: 'call', source: l.source, callAt: at, answers: l.answers },
        { panelUrl }
      );
      await sendLeadMail(mailer, { ...mail, replyTo: l.email || undefined, idempotencyKey: `call-${l.id}-${at.getTime()}` });
    } catch (e) {
      console.error('booking: admissions email failed', e);
    }
  }

  if (l.email) {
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
                    description: `Te llamamos al ${l.phone || 'teléfono que nos diste'}. Cambiar o cancelar: ${manageUrl}`,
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

// POST /api/public/booking  { id, token, at, tz?, country? } — reserva o cambia la llamada del lead.
export async function POST(req: NextRequest) {
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }
  const auth = await authorizedLead(req, body);
  if ('error' in auth) return auth.error;
  const l = auth.lead;
  if (l.status === 'lost') return NextResponse.json({ error: 'Esta solicitud está cerrada. Escríbenos por WhatsApp y te ayudamos.' }, { status: 409 });

  const at = typeof body.at === 'string' && body.at.length <= 40 ? new Date(body.at) : null;
  if (!at || Number.isNaN(at.getTime())) return NextResponse.json({ error: 'Elige un día y una hora' }, { status: 400 });
  if (l.call_at && new Date(l.call_at).getTime() === at.getTime()) return NextResponse.json({ success: true, at: at.toISOString() });

  const free = await currentFreeSlots(l.owner_id, l.id);
  if (!free.includes(at.toISOString())) {
    return NextResponse.json({ error: 'Esa hora ya no está libre. Elige otra.', code: 'slot_taken' }, { status: 409 });
  }

  const country = countryByCode(body.country);
  const tz = isValidTz(body.tz) ? body.tz : country?.tz || BOOKING_TZ;
  const prevAt = l.call_at;
  const mode: 'booked' | 'moved' = prevAt ? 'moved' : 'booked';
  const note = prevAt
    ? `[${stampNow()}] Ha cambiado su llamada de ${madridLabel(prevAt)} a ${madridLabel(at)} (hora de Madrid).`
    : `[${stampNow()}] Ha reservado su llamada desde la web: ${madridLabel(at)} (hora de Madrid)${tz !== BOOKING_TZ ? `, ${formatTimeIn(at, tz)} en ${countryShortName(country) || tz}` : ''}.`;

  const update: Record<string, unknown> = {
    call_at: at.toISOString(),
    notes: l.notes ? `${l.notes}\n${note}` : note,
    answers: { ...(l.answers || {}), booking: { tz, country: country?.code || null } },
    next_action_at: at.toISOString(),
    updated_at: new Date().toISOString(),
  };
  // En CRM → Llamadas una llamada pendiente es un lead en «Nuevo» con hora; al marcarla hecha pasa a «Llamada».
  // Si ya estaba en seguimiento (contactado, seguimiento o con una llamada anterior hecha), vuelve a «Nuevo» para que aparezca.
  if (['contacted', 'followup', 'call'].includes(l.status)) update.status = 'new';

  const { error } = await supabaseAdmin.from('leads').update(update).eq('id', l.id);
  if (error) {
    // Índice único: alguien ha reservado esa misma hora un instante antes
    if ((error as { code?: string }).code === '23505') {
      return NextResponse.json({ error: 'Esa hora se acaba de ocupar. Elige otra.', code: 'slot_taken' }, { status: 409 });
    }
    console.error('booking: could not save', error);
    return NextResponse.json({ error: 'No se pudo guardar. Inténtalo de nuevo.' }, { status: 500 });
  }

  if (mode === 'booked' && body.consent?.marketing === true) {
    await sendCapiEvent({
      eventName: 'Schedule',
      eventId: `call-${l.id}`,
      sourceUrl: `${siteOriginOf(req)}${l.source === 'landing' ? '/landing' : '/'}`,
      email: l.email,
      phone: l.phone,
      name: l.name,
      ip: getClientIp(req.headers),
      userAgent: req.headers.get('user-agent'),
      fbp: typeof body.fbp === 'string' ? body.fbp : null,
      fbc: typeof body.fbc === 'string' ? body.fbc : null,
    });
  }

  await notify(req, l, mode, at, prevAt, tz, countryShortName(country));
  return NextResponse.json({ success: true, at: at.toISOString(), mode });
}

// DELETE /api/public/booking  { id, token } — cancela la llamada (libera la franja).
export async function DELETE(req: NextRequest) {
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }
  const auth = await authorizedLead(req, body);
  if ('error' in auth) return auth.error;
  const l = auth.lead;
  if (!l.call_at) return NextResponse.json({ success: true });

  const note = `[${stampNow()}] Ha cancelado su llamada de ${madridLabel(l.call_at)} (hora de Madrid) desde el enlace del email.`;
  const { error } = await supabaseAdmin
    .from('leads')
    .update({ call_at: null, notes: l.notes ? `${l.notes}\n${note}` : note, next_action_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq('id', l.id);
  if (error) {
    console.error('booking: could not cancel', error);
    return NextResponse.json({ error: 'No se pudo cancelar. Inténtalo de nuevo.' }, { status: 500 });
  }
  const tz = isValidTz(l.answers?.booking?.tz) ? l.answers.booking.tz : BOOKING_TZ;
  await notify(req, l, 'cancelled', null, l.call_at, tz, countryShortName(countryByCode(l.answers?.booking?.country)));
  return NextResponse.json({ success: true });
}
