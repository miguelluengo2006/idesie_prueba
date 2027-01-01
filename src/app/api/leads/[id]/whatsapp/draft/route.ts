import { NextRequest, NextResponse } from 'next/server';
import { siteUrlFrom } from '@/lib/crmServer';
import { GisellaError, draftReply } from '@/lib/gisellaServer';
import { agencyUser } from '@/lib/routeAuth';
import { checkRateLimit, isValidUUID } from '@/lib/validation';

export const maxDuration = 60;

// POST /api/leads/[id]/whatsapp/draft → un borrador de respuesta escrito por Gisella. No envía ni guarda nada.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await agencyUser(req, { write: true });
  if ('error' in auth) return auth.error;
  const { id } = await params;
  if (!isValidUUID(id)) return NextResponse.json({ error: 'No encontramos a esta persona.' }, { status: 400 });
  if (!checkRateLimit(`wa-draft:${auth.userId}`, 40, 10 * 60_000).allowed) return NextResponse.json({ error: 'Demasiados borradores seguidos. Espera unos minutos.' }, { status: 429 });
  try {
    return NextResponse.json({ text: await draftReply(auth.ownerId, id, siteUrlFrom(req)) });
  } catch (e) {
    if (!(e instanceof GisellaError)) console.error('Gisella (borrador):', e);
    return NextResponse.json({ error: e instanceof GisellaError ? e.message : 'No he podido escribir el borrador. Inténtalo otra vez.' }, { status: 503 });
  }
}
