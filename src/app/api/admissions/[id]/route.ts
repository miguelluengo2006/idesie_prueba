import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { agencyUser } from '@/lib/routeAuth';
import { isApplicationStatus, isUuid, programOf, reqsFor } from '@/lib/students';
import { loadBundle, loadAllRequirements, mailStudent, signedFileUrl, studentUpdateEmail, syncLeadFromApplication } from '@/lib/studentsServer';

const siteOf = (req: NextRequest) => (process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin).replace(/\/$/, '');

async function ownApp(ownerId: string, id: string) {
  if (!isUuid(id)) return null;
  const b = await loadBundle(id);
  return b && b.app.owner_id === ownerId ? b : null;
}

// GET /api/admissions/:id → la solicitud completa, con enlaces firmados (5 min) a documentos y justificantes
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await agencyUser(req);
  if ('error' in auth) return auth.error;
  const { id } = await params;
  const b = await ownApp(auth.ownerId, id);
  if (!b) return NextResponse.json({ error: 'No encontrada' }, { status: 404 });
  const [{ data: docRows }, { data: payRows }, reqs] = await Promise.all([
    supabaseAdmin.from('student_documents').select('id, storage_path, file_name').eq('application_id', id),
    supabaseAdmin.from('student_payments').select('id, receipt_path, receipt_name').eq('application_id', id),
    loadAllRequirements(auth.ownerId),
  ]);
  const docUrls: Record<string, string | null> = {};
  for (const d of docRows || []) docUrls[d.id] = await signedFileUrl(d.storage_path);
  const receiptUrls: Record<string, string | null> = {};
  for (const p of payRows || []) if (p.receipt_path) receiptUrls[p.id] = await signedFileUrl(p.receipt_path);
  return NextResponse.json({ ...b, requirements: reqsFor(reqs, b.app), catalog: reqs.filter((r) => r.active && !r.application_id), docUrls, receiptUrls });
}

// PATCH /api/admissions/:id { status?, teamNotes?, cohortId?, message? } → decisión del equipo (avisa al alumno)
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await agencyUser(req, { write: true });
  if ('error' in auth) return auth.error;
  const { id } = await params;
  const b = await ownApp(auth.ownerId, id);
  if (!b) return NextResponse.json({ error: 'No encontrada' }, { status: 404 });
  const body = await req.json().catch(() => null);
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (typeof body?.teamNotes === 'string') patch.team_notes = body.teamNotes.slice(0, 4000);
  if (body?.cohortId !== undefined) patch.cohort_id = isUuid(body.cohortId) ? body.cohortId : null;
  if (body?.modality === 'online' || body?.modality === 'presencial') {
    patch.program = programOf(body.modality);
    if (body.modality === 'online') patch.cohort_id = null;
  }
  let newStatus: string | null = null;
  if (body?.status !== undefined) {
    if (!isApplicationStatus(body.status)) return NextResponse.json({ error: 'Estado no válido' }, { status: 400 });
    if (body.status !== b.app.status) {
      newStatus = body.status;
      patch.status = body.status;
      if (['accepted', 'rejected'].includes(body.status)) patch.decided_at = new Date().toISOString();
    }
  }
  const { error } = await supabaseAdmin.from('student_applications').update(patch).eq('id', id);
  if (error) {
    if ((error as { code?: string }).code === '23505') return NextResponse.json({ error: 'Ya tiene otra solicitud abierta en esa convocatoria.' }, { status: 409 });
    return NextResponse.json({ error: 'No se pudo guardar' }, { status: 500 });
  }
  const message = typeof body?.message === 'string' ? body.message.trim().slice(0, 1200) : '';
  if (newStatus === 'needs_changes' || newStatus === 'accepted' || newStatus === 'rejected') {
    await mailStudent(b.student.email, studentUpdateEmail(b.student.name, newStatus, message, siteOf(req)));
  }
  await syncLeadFromApplication(id);
  return NextResponse.json({ ok: true });
}

// DELETE /api/admissions/:id → retira la solicitud (no borra documentos: quedan para el historial)
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await agencyUser(req, { write: true });
  if ('error' in auth) return auth.error;
  const { id } = await params;
  const b = await ownApp(auth.ownerId, id);
  if (!b) return NextResponse.json({ error: 'No encontrada' }, { status: 404 });
  await supabaseAdmin.from('student_applications').update({ status: 'withdrawn', updated_at: new Date().toISOString() }).eq('id', id);
  return NextResponse.json({ ok: true });
}
