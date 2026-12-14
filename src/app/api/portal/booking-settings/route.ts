import { NextRequest, NextResponse } from 'next/server';
import { agencyUser } from '@/lib/routeAuth';
import { loadAvailability, saveAvailability } from '@/lib/bookingServer';
import { sanitizeAvailability } from '@/lib/booking';

// GET /api/portal/booking-settings — horario de llamadas que ve la web (hora de Madrid) y días cerrados.
export async function GET(req: NextRequest) {
  const auth = await agencyUser(req);
  if ('error' in auth) return auth.error;
  return NextResponse.json(await loadAvailability(auth.ownerId));
}

// PUT /api/portal/booking-settings  { weekly, blockedDates } — solo con permiso de edición.
export async function PUT(req: NextRequest) {
  const auth = await agencyUser(req, { write: true });
  if ('error' in auth) return auth.error;
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }
  const avail = sanitizeAvailability(body);
  if (!(await saveAvailability(auth.ownerId, avail))) return NextResponse.json({ error: 'No se pudo guardar' }, { status: 500 });
  return NextResponse.json(avail);
}
