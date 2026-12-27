import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { getClientIp } from '@/lib/security';
import { checkRateLimit } from '@/lib/validation';
import { canEditDocs, uploadPath, validateUpload } from '@/lib/students';
import { signedUpload } from '@/lib/studentsServer';
import { studentContext } from '@/lib/studentRoute';

// POST /api/students/uploads { kind: 'doc'|'receipt', name, type, size } → permiso para subir un archivo a su carpeta
export async function POST(req: NextRequest) {
  const ctx = await studentContext(req, { post: true });
  if ('error' in ctx) return ctx.error;
  if (!checkRateLimit(`alumnos-upload:${getClientIp(req.headers)}`, 40, 60 * 60_000).allowed) {
    return NextResponse.json({ error: 'Has subido muchos archivos seguidos. Espera un rato.' }, { status: 429 });
  }
  const body = await req.json().catch(() => null);
  const kind = body?.kind === 'receipt' ? 'receipt' : 'doc';
  if (kind === 'doc' && !canEditDocs(ctx.app.status)) return NextResponse.json({ error: 'Esta solicitud está cerrada.' }, { status: 409 });
  const bad = validateUpload({ size: Number(body?.size || 0), type: String(body?.type || ''), name: String(body?.name || '') });
  if (bad) return NextResponse.json({ error: bad }, { status: 400 });
  const signed = await signedUpload(uploadPath(ctx.app.id, kind, randomUUID(), String(body.type)));
  if (!signed) return NextResponse.json({ error: 'No hemos podido preparar la subida. Inténtalo de nuevo.' }, { status: 500 });
  return NextResponse.json({ ...signed, url: `${(process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '')}/storage/v1/object/upload/sign/student-docs/${signed.path}?token=${encodeURIComponent(signed.token)}` });
}
