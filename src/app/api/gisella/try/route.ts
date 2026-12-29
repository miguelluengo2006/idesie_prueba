import { NextRequest, NextResponse } from 'next/server';
import { agencyUser } from '@/lib/routeAuth';
import { cleanTurns } from '@/lib/gisella';
import { GisellaError, tryGisella } from '@/lib/gisellaServer';
import { cleanSettings } from '@/lib/gisellaSettings';
import { loadGisella } from '@/lib/gisellaSettingsServer';
import { siteUrlFrom } from '@/lib/crmServer';
import { checkRateLimit } from '@/lib/validation';

export const maxDuration = 60;

// POST /api/gisella/try { turns, settings } → cómo contestaría a un lead con esos ajustes. No envía ni guarda nada.
export async function POST(req: NextRequest) {
  const auth = await agencyUser(req);
  if ('error' in auth) return auth.error;
  if (!checkRateLimit(`gisella-try:${auth.userId}`, 40, 10 * 60_000).allowed) return NextResponse.json({ error: 'Demasiadas pruebas seguidas. Espera unos minutos.' }, { status: 429 });
  const b = await req.json().catch(() => null);
  const turns = cleanTurns(b?.turns);
  if (!turns) return NextResponse.json({ error: 'Escribe un mensaje.' }, { status: 400 });
  try {
    return NextResponse.json({ text: await tryGisella(auth.ownerId, turns, cleanSettings(b?.settings, await loadGisella(auth.ownerId)), siteUrlFrom(req)) });
  } catch (e) {
    if (!(e instanceof GisellaError)) console.error('Gisella (prueba):', e);
    return NextResponse.json({ error: e instanceof GisellaError ? e.message : 'No ha podido contestar. Inténtalo otra vez.' }, { status: 503 });
  }
}
