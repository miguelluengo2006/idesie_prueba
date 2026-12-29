import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { canEditDocs, isOwnUploadPath, isUuid, safeFileName, validateUpload } from '@/lib/students';
import { DOC_FIELDS, notifyTeam, removeFile, requirementsOf, storedFileInfo } from '@/lib/studentsServer';
import { siteOf, studentContext } from '@/lib/studentRoute';

// POST /api/students/documents { requirementId, path, fileName } → registra un documento ya subido (sustituye al anterior)
export async function POST(req: NextRequest) {
  const ctx = await studentContext(req, { post: true });
  if ('error' in ctx) return ctx.error;
  const { student, app } = ctx;
  if (!canEditDocs(app.status)) return NextResponse.json({ error: 'Esta solicitud está cerrada.' }, { status: 409 });
  const body = await req.json().catch(() => null);
  const requirementId = body?.requirementId;
  const path = body?.path;
  if (!isUuid(requirementId)) return NextResponse.json({ error: 'Documento no válido.' }, { status: 400 });
  if (!isOwnUploadPath(path, app.id, 'doc')) return NextResponse.json({ error: 'Archivo no válido.' }, { status: 400 });
  const req0 = (await requirementsOf(app)).find((r) => r.id === requirementId);
  if (!req0) return NextResponse.json({ error: 'Ese documento ya no se pide.' }, { status: 400 });
  if (req0.kind === 'form') return NextResponse.json({ error: 'Este documento se rellena en la web, no hace falta subirlo.' }, { status: 400 });
  const info = await storedFileInfo(path);
  if (!info) return NextResponse.json({ error: 'No encontramos el archivo. Vuelve a subirlo.' }, { status: 400 });
  const bad = validateUpload({ size: info.size, type: info.mime, name: String(body?.fileName || '') });
  if (bad) {
    await removeFile(path);
    return NextResponse.json({ error: bad }, { status: 400 });
  }
  const file = { name: String(body?.fileName || 'documento'), type: info.mime, size: info.size };

  // El anterior de ese mismo documento queda como sustituido (se conserva para el historial)
  await supabaseAdmin.from('student_documents').update({ status: 'replaced' }).eq('application_id', app.id).eq('requirement_id', req0.id).neq('status', 'replaced');
  const { data, error } = await supabaseAdmin
    .from('student_documents')
    .insert({ application_id: app.id, requirement_id: req0.id, label: req0.label, storage_path: path, file_name: safeFileName(file.name), mime: file.type, size_bytes: file.size })
    .select(DOC_FIELDS)
    .single();
  if (error) {
    console.error('[alumnos] documento no registrado', error);
    return NextResponse.json({ error: 'No hemos podido guardar el archivo. Inténtalo de nuevo.' }, { status: 500 });
  }
  await supabaseAdmin.from('student_applications').update({ updated_at: new Date().toISOString() }).eq('id', app.id);
  // Si la solicitud ya está en revisión o admitida, el equipo tiene que ver el cambio
  if (app.status === 'submitted' || app.status === 'accepted') {
    await notifyTeam(siteOf(req), app.id, '📄 <b>Documento nuevo en una solicitud</b>', [`👤 ${student.name}`, `📎 ${req0.label}`]);
  }
  return NextResponse.json({ document: data });
}
