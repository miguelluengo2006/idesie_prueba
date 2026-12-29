import { NextRequest, NextResponse } from 'next/server';
import { getClientIp, reportSuspicious } from '@/lib/security';
import { checkRateLimit } from '@/lib/validation';
import { guardJobBoardPost } from '@/lib/jobBoardServer';
import { STUDENT_SESSION_COOKIE } from '@/lib/students';
import { hasStudentPassword } from '@/lib/studentPasswordServer';
import { redeemStudentToken, studentCookieOptions } from '@/lib/studentsServer';

// POST /api/students/session { token } → canjea el enlace del email por una sesión (cookie HttpOnly)
export async function POST(req: NextRequest) {
  const blocked = await guardJobBoardPost(req);
  if (blocked) return blocked;
  const ip = getClientIp(req.headers);
  const ua = req.headers.get('user-agent');
  if (!checkRateLimit(`alumnos-session:${ip}`, 10, 10 * 60_000).allowed) {
    await reportSuspicious({ ip, kind: 'rate_limited', path: '/api/students/session', userAgent: ua });
    return NextResponse.json({ error: 'Demasiados intentos. Espera unos minutos.' }, { status: 429 });
  }
  const body = await req.json().catch(() => null);
  const session = await redeemStudentToken(String(body?.token ?? ''), { ip, userAgent: ua }).catch(() => null);
  if (!session) {
    await reportSuspicious({ ip, kind: 'login_failed', path: '/api/students/session', userAgent: ua, detail: 'espacio de alumnos' });
    return NextResponse.json({ error: 'El enlace no es válido o ha caducado.' }, { status: 400 });
  }
  const res = NextResponse.json({ ok: true, hasPassword: await hasStudentPassword(session.studentId).catch(() => true) });
  res.cookies.set(STUDENT_SESSION_COOKIE, session.token, studentCookieOptions());
  res.headers.set('Cache-Control', 'no-store');
  return res;
}
