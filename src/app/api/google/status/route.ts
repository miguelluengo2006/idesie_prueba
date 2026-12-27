import { NextRequest, NextResponse } from 'next/server';
import { agencyUser } from '@/lib/routeAuth';
import { disconnectGoogle, googleConfigured, googleConnection } from '@/lib/googleMeet';

// GET /api/google/status → si hay cuenta de Google conectada para Meet
export async function GET(req: NextRequest) {
  const auth = await agencyUser(req);
  if ('error' in auth) return auth.error;
  return NextResponse.json({ configured: googleConfigured(), connection: await googleConnection(auth.ownerId) });
}

// DELETE /api/google/status → desconecta la cuenta (las llamadas ya creadas siguen en su Calendar)
export async function DELETE(req: NextRequest) {
  const auth = await agencyUser(req, { write: true });
  if ('error' in auth) return auth.error;
  await disconnectGoogle(auth.ownerId);
  return NextResponse.json({ ok: true });
}
