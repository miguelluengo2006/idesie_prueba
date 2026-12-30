import { NextRequest, NextResponse } from 'next/server';
import { loadGisella } from '@/lib/gisellaSettingsServer';
import { agencyUser } from '@/lib/routeAuth';
import { LIBRARY, statusOf } from '@/lib/waLibrary';
import { forgetTemplates, loadTemplates, requestTemplates } from '@/lib/waTemplatesServer';

export const maxDuration = 60;

async function state() {
  const { statuses, error } = await loadTemplates();
  return { error, templates: LIBRARY.map(({ name }) => ({ name, status: statusOf(statuses?.[name]?.status), reason: statuses?.[name]?.reason ?? null })) };
}

// GET /api/gisella/templates → cómo está en Meta cada plantilla de la biblioteca
export async function GET(req: NextRequest) {
  const auth = await agencyUser(req);
  if ('error' in auth) return auth.error;
  await loadGisella(auth.ownerId);
  forgetTemplates();
  return NextResponse.json(await state());
}

// POST /api/gisella/templates { names } → las manda a Meta para que las apruebe
export async function POST(req: NextRequest) {
  const auth = await agencyUser(req, { write: true });
  if ('error' in auth) return auth.error;
  const b = await req.json().catch(() => null);
  const names = Array.isArray(b?.names) ? b.names.filter((n: unknown) => LIBRARY.some((t) => t.name === n)) : [];
  if (!names.length) return NextResponse.json({ error: 'Elige alguna plantilla.' }, { status: 400 });
  await loadGisella(auth.ownerId);
  try {
    const r = await requestTemplates(names);
    return NextResponse.json({ ...r, ...(await state()) });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'No se han podido pedir.' }, { status: 502 });
  }
}
