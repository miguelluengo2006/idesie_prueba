import { NextRequest, NextResponse, after } from 'next/server';
import { getClientIp, reportSuspicious } from '@/lib/security';
import { checkRateLimit, isValidEmail } from '@/lib/validation';
import { guardJobBoardPost, linkOrigin } from '@/lib/jobBoardServer';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { STUDENT_SESSION_COOKIE } from '@/lib/students';
import { PASSWORD_MAX, normPassword, passwordProblem } from '@/lib/studentPassword';
import { cameFromFreshLink, checkStudentPassword, hasStudentPassword, saveStudentPassword } from '@/lib/studentPasswordServer';
import { currentStudent, mailStudent, openStudentSession, studentCookieOptions, studentPasswordChangedEmail } from '@/lib/studentsServer';

const PATH = '/api/students/password';
// Una sola respuesta para todo lo que falle: ni quién tiene cuenta, ni quién tiene contraseña, ni si está bloqueada
const NO = 'El email o la contraseña no son correctos. Si has fallado varias veces, espera 15 minutos o entra con un enlace a tu email.';

async function limited(req: NextRequest, key: string, max: number) {
  const ip = getClientIp(req.headers);
  if (checkRateLimit(`${key}:${ip}`, max, 10 * 60_000).allowed) return null;
  await reportSuspicious({ ip, kind: 'rate_limited', path: PATH, userAgent: req.headers.get('user-agent') });
  return NextResponse.json({ error: 'Demasiados intentos. Espera unos minutos.' }, { status: 429 });
}

// POST /api/students/password { email, password } → entra con contraseña
export async function POST(req: NextRequest) {
  const blocked = (await guardJobBoardPost(req)) || (await limited(req, 'alumnos-pass', 12));
  if (blocked) return blocked;
  const ip = getClientIp(req.headers);
  const userAgent = req.headers.get('user-agent');
  const body = await req.json().catch(() => null);
  const email = String(body?.email ?? '').trim().toLowerCase();
  const password = normPassword(body?.password);
  if (!isValidEmail(email) || !password) return NextResponse.json({ error: 'Escribe tu email y tu contraseña.' }, { status: 400 });
  try {
    const { data: st } = await supabaseAdmin.from('students').select('id, active').eq('email', email).maybeSingle();
    const ok = !body?.website && password.length <= PASSWORD_MAX && (await checkStudentPassword(st?.active ? st.id : null, password));
    if (!ok || !st) {
      await reportSuspicious({ ip, kind: 'login_failed', path: PATH, userAgent, detail: 'espacio de alumnos' });
      return NextResponse.json({ error: NO }, { status: 401 });
    }
    const res = NextResponse.json({ ok: true });
    res.cookies.set(STUDENT_SESSION_COOKIE, await openStudentSession(st.id, 'password', { ip, userAgent }), studentCookieOptions());
    res.headers.set('Cache-Control', 'no-store');
    return res;
  } catch (e) {
    console.error('[alumnos] acceso con contraseña', e instanceof Error ? e.message : e);
    return NextResponse.json({ error: 'No hemos podido comprobarlo. Inténtalo de nuevo o entra con un enlace a tu email.' }, { status: 500 });
  }
}

// PUT /api/students/password { password, current? } → crea o cambia la contraseña (con la sesión abierta)
export async function PUT(req: NextRequest) {
  const blocked = (await guardJobBoardPost(req)) || (await limited(req, 'alumnos-pass-new', 10));
  if (blocked) return blocked;
  const student = await currentStudent();
  if (!student) return NextResponse.json({ error: 'Tu sesión ha caducado. Vuelve a entrar.' }, { status: 401 });
  const body = await req.json().catch(() => null);
  const problem = passwordProblem(body?.password, student.email);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  try {
    // Una sesión abierta en un ordenador ajeno no basta para quedarse con la cuenta: hace falta la actual o el email
    if (!(await cameFromFreshLink())) {
      const has = await hasStudentPassword(student.id);
      if (!has) return NextResponse.json({ error: 'Para crear tu contraseña, pide un enlace a tu email y entra con él.', needsLink: true }, { status: 403 });
      const current = normPassword(body?.current);
      if (!current || current.length > PASSWORD_MAX || !(await checkStudentPassword(student.id, current))) return NextResponse.json({ error: 'La contraseña actual no es correcta. Si has fallado varias veces, espera 15 minutos.' }, { status: 403 });
    }
    await saveStudentPassword(student.id, normPassword(body.password));
  } catch (e) {
    console.error('[alumnos] contraseña no guardada', e instanceof Error ? e.message : e);
    return NextResponse.json({ error: 'No se pudo guardar. Inténtalo de nuevo.' }, { status: 500 });
  }
  const origin = linkOrigin(req);
  after(() => mailStudent(student.email, studentPasswordChangedEmail(student.name, origin)));
  return NextResponse.json({ ok: true });
}
