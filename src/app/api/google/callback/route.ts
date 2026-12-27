import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { connectGoogle, googleConfigured, verifyState } from '@/lib/googleMeet';
import { googleSite } from '@/lib/googleSite';

export const dynamic = 'force-dynamic';

// GET /api/google/callback?code&state → vuelta de Google: guarda la conexión y vuelve a Llamadas
export async function GET(req: NextRequest) {
  const site = googleSite(req);
  const back = (q: string) => NextResponse.redirect(`${site}/portal/calls?google=${q}`, 303);
  const url = new URL(req.url);
  if (url.searchParams.get('error')) return back('cancelado');
  const who = verifyState(url.searchParams.get('state'));
  const code = url.searchParams.get('code');
  if (!who || !code || !googleConfigured()) return back('error');
  // Solo un miembro del equipo con acceso a ese panel
  const { data: owner } = await supabaseAdmin.auth.admin.getUserById(who.ownerId);
  if (!owner?.user) return back('error');
  const r = await connectGoogle(site, code, who);
  return back('error' in r ? `error&motivo=${encodeURIComponent(r.error.slice(0, 160))}` : 'ok');
}
