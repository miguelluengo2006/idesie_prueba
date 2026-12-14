import { NextRequest, NextResponse } from 'next/server';
import { getClientIp, isBlocked } from '@/lib/security';
import { checkRateLimit } from '@/lib/validation';
import { BOOKING_TZ, CALL_DURATION_MIN } from '@/lib/booking';
import { agencyOwner, currentFreeSlots } from '@/lib/bookingServer';
import { validLeadToken } from '@/lib/metaCapi';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// GET /api/public/booking/slots — huecos libres para la llamada con admisiones (instantes UTC).
// Con ?lead=<id>&t=<firma> la llamada que ya tiene esa persona no cuenta como ocupada (para cambiarla).
// No devuelve nada personal: solo qué horas están libres.
export async function GET(req: NextRequest) {
  const ip = getClientIp(req.headers);
  if (await isBlocked(ip)) return NextResponse.json({ error: 'No disponible' }, { status: 403 });
  if (!checkRateLimit(`slots:${ip}`, 30, 60 * 1000).allowed) {
    return NextResponse.json({ error: 'Demasiados intentos. Espera un momento.' }, { status: 429 });
  }
  const owner = await agencyOwner();
  if (!owner) return NextResponse.json({ error: 'Las reservas no están disponibles todavía' }, { status: 503 });

  const lead = req.nextUrl.searchParams.get('lead') || '';
  const token = req.nextUrl.searchParams.get('t') || '';
  const except = UUID_RE.test(lead) && validLeadToken(lead, token) ? lead : undefined;

  const slots = await currentFreeSlots(owner.id, except);
  return NextResponse.json(
    { slots, schoolTz: BOOKING_TZ, durationMin: CALL_DURATION_MIN },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
