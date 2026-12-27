import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { isUuid } from '@/lib/students';
import { openCohorts } from '@/lib/studentsServer';
import { studentContext } from '@/lib/studentRoute';

// PATCH /api/students/application { cohortId?, country? } → el alumno cambia de convocatoria o su país antes de enviarla
export async function PATCH(req: NextRequest) {
  const ctx = await studentContext(req, { post: true });
  if ('error' in ctx) return ctx.error;
  const { app } = ctx;
  if (app.status !== 'draft' && app.status !== 'needs_changes') return NextResponse.json({ error: 'Para cambiar la convocatoria escríbenos.' }, { status: 409 });
  const body = await req.json().catch(() => null);
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (body?.cohortId !== undefined) {
    if (!isUuid(body.cohortId) || !(await openCohorts(app.owner_id)).some((c) => c.id === body.cohortId)) return NextResponse.json({ error: 'Convocatoria no válida.' }, { status: 400 });
    patch.cohort_id = body.cohortId;
  }
  if (typeof body?.country === 'string') patch.country = body.country.trim().slice(0, 80);
  const { error } = await supabaseAdmin.from('student_applications').update(patch).eq('id', app.id);
  if (error) {
    // Índice único: ya tiene otra solicitud abierta en esa convocatoria
    if ((error as { code?: string }).code === '23505') return NextResponse.json({ error: 'Ya tienes una solicitud en esa convocatoria.' }, { status: 409 });
    return NextResponse.json({ error: 'No se pudo guardar.' }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
