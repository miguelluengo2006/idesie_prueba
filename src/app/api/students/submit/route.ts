import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { canSubmit, docsProgress, reqsFor } from '@/lib/students';
import { loadBundle, loadRequirements, notifyTeam, syncLeadFromApplication } from '@/lib/studentsServer';
import { siteOf, studentContext } from '@/lib/studentRoute';

// POST /api/students/submit → envía la solicitud a revisión (con toda la documentación obligatoria)
export async function POST(req: NextRequest) {
  const ctx = await studentContext(req, { post: true });
  if ('error' in ctx) return ctx.error;
  const { student, app } = ctx;
  const [bundle, reqs] = await Promise.all([loadBundle(app.id), loadRequirements(app.owner_id).then((r) => reqsFor(r, app.program))]);
  if (!bundle) return NextResponse.json({ error: 'No encontrada' }, { status: 404 });
  const progress = docsProgress(reqs, bundle.docs);
  if (!canSubmit(app.status, progress)) {
    return NextResponse.json({ error: progress.missing.length ? `Te falta: ${progress.missing.map((r) => r.label).join(', ')}.` : 'Esta solicitud ya está enviada.' }, { status: 409 });
  }
  const resubmit = app.status === 'needs_changes';
  const now = new Date().toISOString();
  await supabaseAdmin.from('student_applications').update({ status: 'submitted', submitted_at: now, updated_at: now }).eq('id', app.id);
  await syncLeadFromApplication(app.id);
  await notifyTeam(siteOf(req), app.id, resubmit ? '🔁 <b>Solicitud corregida, lista para revisar</b>' : '📥 <b>Solicitud completa, lista para revisar</b>', [
    `👤 ${student.name}`,
    bundle.cohort ? `📅 ${bundle.cohort.name}` : '',
    `📎 ${progress.uploaded} documentos`,
  ]);
  return NextResponse.json({ ok: true, status: 'submitted' });
}
