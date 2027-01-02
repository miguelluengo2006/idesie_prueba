import { NextRequest, NextResponse } from 'next/server';
import { agencyUser } from '@/lib/routeAuth';
import { calendlyAccount, calendlyStatus, syncCalendly } from '@/lib/calendlyServer';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;
const siteOriginOf = (req: NextRequest) => (process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin).replace(/\/$/, '');

// GET /api/portal/calendly → cuenta conectada, evento y última sincronización
export async function GET(req: NextRequest) {
  const auth = await agencyUser(req);
  if ('error' in auth) return auth.error;
  return NextResponse.json(await calendlyStatus(auth.ownerId));
}

// POST /api/portal/calendly → sincroniza ahora (y vuelve a leer la cuenta por si han cambiado el evento)
export async function POST(req: NextRequest) {
  const auth = await agencyUser(req, { write: true });
  if ('error' in auth) return auth.error;
  await calendlyAccount(auth.ownerId, true);
  const r = await syncCalendly(auth.ownerId, siteOriginOf(req));
  return NextResponse.json({ ...r, status: await calendlyStatus(auth.ownerId) });
}
