import { NextRequest, NextResponse } from 'next/server';
import { loadGisella } from '@/lib/gisellaSettingsServer';
import { leadMessages, listOutbox, runOutbox, type OutboxAction } from '@/lib/outboxServer';
import { agencyUser } from '@/lib/routeAuth';
import { isValidUUID } from '@/lib/validation';
import { loadTemplates } from '@/lib/waTemplatesServer';

export const dynamic = 'force-dynamic';
const siteOf = (req: NextRequest) => process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin;

// GET /api/outbox → lo que toca enviar hoy · ?lead=<id> → los mensajes que se le pueden mandar a esa persona
export async function GET(req: NextRequest) {
  const auth = await agencyUser(req);
  if ('error' in auth) return auth.error;
  await loadGisella(auth.ownerId);
  const lead = req.nextUrl.searchParams.get('lead');
  if (!lead) {
    const [box, meta] = await Promise.all([listOutbox(auth.ownerId, siteOf(req)), loadTemplates()]);
    return NextResponse.json({ ...box, templates: meta.templates });
  }
  const items = isValidUUID(lead) ? await leadMessages(auth.ownerId, lead) : null;
  return items ? NextResponse.json({ items, templates: (await loadTemplates()).templates }) : NextResponse.json({ error: 'No encontramos a esta persona.' }, { status: 404 });
}

// POST /api/outbox { id, rev, channel, subject, text, template } → envía · { id, rev, skip: true } → no enviarlo
export async function POST(req: NextRequest) {
  const auth = await agencyUser(req, { write: true });
  if ('error' in auth) return auth.error;
  const b = (await req.json().catch(() => null)) as OutboxAction | null;
  if (!b || typeof b.id !== 'string' || typeof b.rev !== 'string' || [b.text, b.subject, b.channel].some((v) => v !== undefined && typeof v !== 'string')) return NextResponse.json({ error: 'Petición no válida' }, { status: 400 });
  const t = b.template;
  if (t !== undefined && !(t && typeof t.name === 'string' && typeof t.language === 'string' && typeof t.link === 'string' && Array.isArray(t.values) && t.values.every((v) => typeof v === 'string'))) return NextResponse.json({ error: 'Plantilla no válida' }, { status: 400 });
  await loadGisella(auth.ownerId);
  const r = await runOutbox(auth.ownerId, { ...b, skip: b.skip === true }, siteOf(req));
  return 'error' in r ? NextResponse.json({ error: r.error }, { status: r.status }) : NextResponse.json({ ok: true });
}
