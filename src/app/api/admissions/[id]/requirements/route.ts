import { NextRequest, NextResponse } from 'next/server';
import { agencyUser } from '@/lib/routeAuth';
import { cleanDocChoices } from '@/lib/students';
import { loadBundle, setDocsForApplication } from '@/lib/studentsServer';

// PUT /api/admissions/:id/requirements { docs: [{ id? , label }] } → qué documentos se piden a esta persona
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await agencyUser(req, { write: true });
  if ('error' in auth) return auth.error;
  const { id } = await params;
  const b = await loadBundle(id);
  if (!b || b.app.owner_id !== auth.ownerId) return NextResponse.json({ error: 'No encontrada' }, { status: 404 });
  const docs = cleanDocChoices((await req.json().catch(() => null))?.docs);
  if (!docs) return NextResponse.json({ error: 'Lista no válida' }, { status: 400 });
  if (!(await setDocsForApplication(auth.ownerId, id, docs))) return NextResponse.json({ error: 'No se pudo guardar' }, { status: 500 });
  return NextResponse.json({ ok: true });
}
