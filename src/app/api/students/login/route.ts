import { NextRequest, NextResponse, after } from 'next/server';
import { getClientIp, reportSuspicious } from '@/lib/security';
import { checkRateLimit, isValidEmail } from '@/lib/validation';
import { guardJobBoardPost, linkOrigin } from '@/lib/jobBoardServer';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { createStudentLoginLink, mailStudent, studentLoginEmail } from '@/lib/studentsServer';

// Siempre la misma respuesta: no se puede averiguar quién tiene espacio de alumno.
const SAME = { ok: true, message: 'Si tu email tiene un espacio de alumno, te acabamos de enviar un enlace para entrar. Revisa tu bandeja (y el correo no deseado).' };

// POST /api/students/login { email } → envía el enlace de acceso
export async function POST(req: NextRequest) {
  const blocked = await guardJobBoardPost(req);
  if (blocked) return blocked;
  const ip = getClientIp(req.headers);
  if (!checkRateLimit(`alumnos-login:${ip}`, 6, 10 * 60_000).allowed) {
    await reportSuspicious({ ip, kind: 'rate_limited', path: '/api/students/login', userAgent: req.headers.get('user-agent') });
    return NextResponse.json({ error: 'Demasiados intentos. Espera unos minutos.' }, { status: 429 });
  }
  const body = await req.json().catch(() => null);
  if (body?.website) return NextResponse.json(SAME);
  const email = String(body?.email ?? '').trim().toLowerCase();
  if (!isValidEmail(email)) return NextResponse.json({ error: 'Escribe un email válido.' }, { status: 400 });
  if (!checkRateLimit(`alumnos-login-email:${email}`, 3, 10 * 60_000).allowed) return NextResponse.json(SAME);
  const origin = linkOrigin(req);
  after(async () => {
    try {
      const { data: st } = await supabaseAdmin.from('students').select('id, name, active').eq('email', email).maybeSingle();
      if (!st?.active) return;
      const link = await createStudentLoginLink(st.id, { ip, origin });
      if (link) await mailStudent(email, studentLoginEmail(st.name, link, false));
    } catch (e) {
      console.error('[alumnos] enlace no enviado', e instanceof Error ? e.message : e);
    }
  });
  await new Promise((r) => setTimeout(r, 400 + Math.random() * 200));
  return NextResponse.json(SAME);
}
