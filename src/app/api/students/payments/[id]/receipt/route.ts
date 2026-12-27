import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { formatEurCents, isOwnUploadPath, isUuid, safeFileName, validateUpload } from '@/lib/students';
import { notifyTeam, removeFile, storedFileInfo } from '@/lib/studentsServer';
import { siteOf, studentContext } from '@/lib/studentRoute';

// POST /api/students/payments/:id/receipt { path, fileName } → registra el justificante de transferencia ya subido
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: 'No encontrado' }, { status: 404 });
  const ctx = await studentContext(req, { post: true });
  if ('error' in ctx) return ctx.error;
  const { data: pay } = await supabaseAdmin.from('student_payments').select('id, application_id, status, concept, amount_cents').eq('id', id).maybeSingle();
  if (!pay || pay.application_id !== ctx.app.id) return NextResponse.json({ error: 'No encontrado' }, { status: 404 });
  if (pay.status === 'paid' || pay.status === 'cancelled') return NextResponse.json({ error: 'Este pago ya está cerrado.' }, { status: 409 });
  const body = await req.json().catch(() => null);
  const path = body?.path;
  if (!isOwnUploadPath(path, ctx.app.id, 'receipt')) return NextResponse.json({ error: 'Archivo no válido.' }, { status: 400 });
  const info = await storedFileInfo(path);
  if (!info) return NextResponse.json({ error: 'No encontramos el justificante. Vuelve a subirlo.' }, { status: 400 });
  const bad = validateUpload({ size: info.size, type: info.mime, name: '' });
  if (bad) {
    await removeFile(path);
    return NextResponse.json({ error: bad }, { status: 400 });
  }
  const file = { name: String(body?.fileName || 'justificante') };
  await supabaseAdmin
    .from('student_payments')
    .update({ status: 'receipt_uploaded', method: 'transfer', receipt_path: path, receipt_name: safeFileName(file.name), updated_at: new Date().toISOString() })
    .eq('id', pay.id);
  await notifyTeam(siteOf(req), ctx.app.id, '🧾 <b>Justificante de transferencia para confirmar</b>', [`👤 ${ctx.student.name}`, `${pay.concept}: ${formatEurCents(pay.amount_cents)}`, 'Compruébalo en el banco y márcalo como pagado.']);
  return NextResponse.json({ ok: true });
}
