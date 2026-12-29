import { NextRequest, NextResponse } from 'next/server';
import { agencyUser } from '@/lib/routeAuth';
import { siteUrlFrom } from '@/lib/crmServer';
import { cleanTurns } from '@/lib/gisella';
import { GisellaError, askGisella } from '@/lib/gisellaServer';
import { canWrite } from '@/lib/teamUtils';
import { checkRateLimit, isValidUUID } from '@/lib/validation';

export const maxDuration = 60;

// POST /api/gisella { turns, focusId } → respuesta de la ayudante del CRM. Guarda cambios en las fichas; lo que sale hacia fuera lo confirma el equipo.
export async function POST(req: NextRequest) {
  const auth = await agencyUser(req);
  if ('error' in auth) return auth.error;
  if (!checkRateLimit(`gisella:${auth.userId}`, 40, 10 * 60_000).allowed) return NextResponse.json({ error: 'Demasiadas preguntas seguidas. Espera unos minutos.' }, { status: 429 });
  const b = await req.json().catch(() => null);
  const turns = cleanTurns(b?.turns);
  if (!turns) return NextResponse.json({ error: 'Escribe una pregunta.' }, { status: 400 });
  try {
    return NextResponse.json(await askGisella(auth.ownerId, turns, { canWrite: canWrite(auth.role), site: siteUrlFrom(req), focusId: typeof b.focusId === 'string' && isValidUUID(b.focusId) ? b.focusId : null }));
  } catch (e) {
    if (e instanceof GisellaError) return NextResponse.json({ error: e.message }, { status: 503 });
    console.error('Gisella:', e);
    return NextResponse.json({ error: 'No he podido contestar. Inténtalo otra vez.' }, { status: 500 });
  }
}
