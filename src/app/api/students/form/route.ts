import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { cleanForm, formErrors } from '@/lib/enrolForm';
import { enrolPdf } from '@/lib/enrolPdf';
import { madridDay } from '@/lib/installments';
import { siteOf, studentContext } from '@/lib/studentRoute';
import { canEditDocs, currentDocFor, programIdOf, safeFileName, uploadPath } from '@/lib/students';
import { loadBundle, notifyTeam, removeFile, requirementsOf, storeFile, type ApplicationRow } from '@/lib/studentsServer';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

export const maxDuration = 30;

/** La solicitud se puede rellenar mientras esté abierta y el equipo no la haya validado. */
async function openForm(app: ApplicationRow) {
  const req = (await requirementsOf(app)).find((r) => r.kind === 'form');
  if (!req || !canEditDocs(app.status)) return { error: 'Ahora no tienes que rellenar la solicitud de inscripción.' };
  const doc = currentDocFor(req.id, (await loadBundle(app.id))?.docs || []);
  if (doc?.status === 'approved') return { error: 'Admisiones ya ha validado tu solicitud. Si hay algo que cambiar, escríbenos.' };
  return { req };
}

// PUT /api/students/form { …respuestas } → guarda lo que lleve, para seguir después
export async function PUT(req: NextRequest) {
  const ctx = await studentContext(req, { post: true });
  if ('error' in ctx) return ctx.error;
  const open = await openForm(ctx.app);
  if (!open.req) return NextResponse.json({ error: open.error }, { status: 409 });
  const form = { ...cleanForm(await req.json().catch(() => null)), signature: '', accept: false };
  const { error } = await supabaseAdmin.from('student_applications').update({ form }).eq('id', ctx.app.id);
  return error ? NextResponse.json({ error: 'No se ha podido guardar. Inténtalo de nuevo.' }, { status: 500 }) : NextResponse.json({ ok: true });
}

// POST /api/students/form { …respuestas } → la firma: genera el PDF del máster y lo deja entre sus documentos
export async function POST(req: NextRequest) {
  const ctx = await studentContext(req, { post: true });
  if ('error' in ctx) return ctx.error;
  const { student, app } = ctx;
  const open = await openForm(app);
  if (!open.req) return NextResponse.json({ error: open.error }, { status: 409 });
  const form = cleanForm(await req.json().catch(() => null));
  const errors = formErrors(form, madridDay());
  if (errors.length) return NextResponse.json({ error: errors[0].message, errors }, { status: 400 });

  const fail = () => NextResponse.json({ error: 'No hemos podido guardar tu solicitud. Tus respuestas siguen aquí: inténtalo de nuevo.' }, { status: 500 });
  const now = new Date();
  const path = uploadPath(app.id, 'doc', randomUUID(), 'application/pdf');
  let size = 0;
  try {
    const pdf = await enrolPdf(form, programIdOf(app.program), now);
    size = pdf.byteLength;
    await storeFile(path, pdf.buffer.slice(pdf.byteOffset, pdf.byteOffset + pdf.byteLength) as ArrayBuffer, 'application/pdf');
  } catch (e) {
    console.error('[alumnos] solicitud de inscripción no generada', e instanceof Error ? e.message : e);
    return fail();
  }
  const { data, error } = await supabaseAdmin
    .from('student_documents')
    .insert({ application_id: app.id, requirement_id: open.req.id, label: open.req.label, storage_path: path, file_name: safeFileName(`Solicitud-inscripcion-${form.firstName}-${form.lastName}.pdf`), mime: 'application/pdf', size_bytes: size })
    .select('id').single();
  if (error || !data) {
    await removeFile(path).catch(() => undefined);
    return fail();
  }
  // La anterior, si la había, queda en el historial como sustituida
  await supabaseAdmin.from('student_documents').update({ status: 'replaced' }).eq('application_id', app.id).eq('requirement_id', open.req.id).neq('id', data.id).neq('status', 'replaced');
  await supabaseAdmin.from('student_applications').update({ form, form_signed_at: now.toISOString(), updated_at: now.toISOString() }).eq('id', app.id);
  if (app.status === 'submitted' || app.status === 'accepted') await notifyTeam(siteOf(req), app.id, '📄 <b>Solicitud de inscripción firmada</b>', [`👤 ${student.name}`]);
  return NextResponse.json({ ok: true });
}
