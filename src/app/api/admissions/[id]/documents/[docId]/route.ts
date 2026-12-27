import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { agencyUser } from '@/lib/routeAuth';
import { isUuid } from '@/lib/students';

// POST /api/admissions/:id/documents/:docId { action: 'approve'|'reject', note? } → validar o pedir que lo cambie
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string; docId: string }> }) {
  const auth = await agencyUser(req, { write: true });
  if ('error' in auth) return auth.error;
  const { id, docId } = await params;
  if (!isUuid(id) || !isUuid(docId)) return NextResponse.json({ error: 'No encontrado' }, { status: 404 });
  const { data: app } = await supabaseAdmin.from('student_applications').select('id, owner_id').eq('id', id).maybeSingle();
  if (!app || app.owner_id !== auth.ownerId) return NextResponse.json({ error: 'No encontrada' }, { status: 404 });
  const body = await req.json().catch(() => null);
  const action = body?.action;
  if (action !== 'approve' && action !== 'reject') return NextResponse.json({ error: 'Acción no válida' }, { status: 400 });
  const note = typeof body?.note === 'string' ? body.note.trim().slice(0, 600) : '';
  if (action === 'reject' && note.length < 3) return NextResponse.json({ error: 'Explica qué tiene que cambiar: el alumno lo verá.' }, { status: 400 });
  const { data: who } = await supabaseAdmin.auth.admin.getUserById(auth.userId);
  const { data, error } = await supabaseAdmin
    .from('student_documents')
    .update({ status: action === 'approve' ? 'approved' : 'rejected', review_note: action === 'reject' ? note : '', reviewed_by: who?.user?.email || null, reviewed_at: new Date().toISOString() })
    .eq('id', docId)
    .eq('application_id', id)
    .neq('status', 'replaced')
    .select('id');
  if (error || !data?.length) return NextResponse.json({ error: 'No se pudo guardar' }, { status: 400 });
  await supabaseAdmin.from('student_applications').update({ updated_at: new Date().toISOString() }).eq('id', id);
  return NextResponse.json({ ok: true });
}
