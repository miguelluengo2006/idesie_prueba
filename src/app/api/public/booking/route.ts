import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { checkRateLimit } from '@/lib/validation';
import { getClientIp, isBlocked, reportSuspicious } from '@/lib/security';
import { sendCapiEvent, validLeadToken } from '@/lib/metaCapi';
import { BOOKING_TZ, countryByCode, countryShortName, isValidTz } from '@/lib/booking';
import { cancelLeadInCalendly } from '@/lib/calendlyServer';
import { BOOKING_LEAD_FIELDS, dropMeet, madridLabel, notifyBooking, saveBooking, stampNow, type BookingLead } from '@/lib/bookingActions';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Comprueba la firma del enlace y devuelve el lead. Quien no tiene la firma no puede tocar la llamada de otro. */
async function authorizedLead(req: NextRequest, body: any): Promise<{ lead: BookingLead } | { error: NextResponse }> {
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
    .select(BOOKING_LEAD_FIELDS)
    .eq('id', id)
    .maybeSingle();
  if (!data) return { error: NextResponse.json({ error: 'No encontrado' }, { status: 404 }) };
  return { lead: data as BookingLead };
}

const siteOriginOf = (req: NextRequest) => (process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin).replace(/\/$/, '');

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
  const country = countryByCode(body.country);
  const tz = isValidTz(body.tz) ? body.tz : country?.tz || BOOKING_TZ;
  const prevAt = l.call_at;
  const saved = await saveBooking(l, at, { tz, country, actor: 'web', site: siteOriginOf(req) });
  if ('code' in saved) {
    if (saved.code === 'slot_taken') return NextResponse.json({ error: `${saved.message} Elige otra.`, code: 'slot_taken' }, { status: 409 });
    return NextResponse.json({ error: 'No se pudo guardar. Inténtalo de nuevo.' }, { status: 500 });
  }
  if (saved.mode === 'same') return NextResponse.json({ success: true, at: at.toISOString() });
  const mode = saved.mode;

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

  await notifyBooking(siteOriginOf(req), l, mode, at, prevAt, tz, countryShortName(country));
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
  await dropMeet(l);
  await cancelLeadInCalendly(l, 'Cancelada desde su enlace de la web');
  await notifyBooking(siteOriginOf(req), l, 'cancelled', null, l.call_at, tz, countryShortName(countryByCode(l.answers?.booking?.country)));
  return NextResponse.json({ success: true });
}
