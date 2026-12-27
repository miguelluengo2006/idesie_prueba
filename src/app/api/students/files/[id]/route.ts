import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { isUuid } from '@/lib/students';
import { signedFileUrl } from '@/lib/studentsServer';
import { studentContext } from '@/lib/studentRoute';

// GET /api/students/files/:id → el alumno ve su propio documento (enlace firmado de 5 minutos)
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: 'No encontrado' }, { status: 404 });
  const ctx = await studentContext(req);
  if ('error' in ctx) return ctx.error;
  const { data: doc } = await supabaseAdmin.from('student_documents').select('storage_path, file_name, application_id').eq('id', id).maybeSingle();
  if (!doc || doc.application_id !== ctx.app.id) return NextResponse.json({ error: 'No encontrado' }, { status: 404 });
  const url = await signedFileUrl(doc.storage_path);
  if (!url) return NextResponse.json({ error: 'No disponible' }, { status: 500 });
  const res = NextResponse.redirect(url, 302);
  res.headers.set('Cache-Control', 'private, no-store');
  res.headers.set('Referrer-Policy', 'no-referrer');
  return res;
}
