import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { agencyUser } from '@/lib/routeAuth';
import { isValidUUID } from '@/lib/validation';

// PATCH /api/setter/lessons/:id  { status: 'approved' | 'rejected' } — Gisella solo aplica lo aprobado.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await agencyUser(req, { write: true });
  if ('error' in auth) return auth.error;
  const { id } = await params;
  const body = await req.json().catch(() => null);
  if (!isValidUUID(id) || !['approved', 'rejected'].includes(body?.status)) return NextResponse.json({ error: 'Petición no válida' }, { status: 400 });
  const { data, error } = await supabaseAdmin.from('setter_lessons').update({ status: body.status, updated_at: new Date().toISOString() }).eq('id', id).eq('owner_id', auth.ownerId).select('id').maybeSingle();
  if (error) return NextResponse.json({ error: 'No se ha podido guardar.' }, { status: 500 });
  if (!data) return NextResponse.json({ error: 'No encontrado' }, { status: 404 });
  return NextResponse.json({ ok: true });
}
