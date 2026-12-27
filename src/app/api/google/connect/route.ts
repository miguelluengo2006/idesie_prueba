import { NextRequest, NextResponse } from 'next/server';
import { agencyUser } from '@/lib/routeAuth';
import { authUrl, googleConfigured, signState } from '@/lib/googleMeet';
import { googleSite } from '@/lib/googleSite';

// POST /api/google/connect → URL de Google para dar permiso a crear eventos con Meet
export async function POST(req: NextRequest) {
  const auth = await agencyUser(req, { write: true });
  if ('error' in auth) return auth.error;
  if (!googleConfigured()) return NextResponse.json({ error: 'Falta configurar el acceso a Google (GOOGLE_OAUTH_CLIENT_ID y GOOGLE_OAUTH_CLIENT_SECRET en Vercel).' }, { status: 409 });
  return NextResponse.json({ url: authUrl(googleSite(req), signState({ ownerId: auth.ownerId, userId: auth.userId })) });
}
