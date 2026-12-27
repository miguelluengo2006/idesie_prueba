import { NextResponse, type NextRequest } from 'next/server';
import { GATE_COOKIE, gateEnabled, isGated, verifyGate } from '@/lib/crmGate';
import { JOB_BOARD_PATH, OFFERS_PATH, SESSION_COOKIE } from '@/lib/jobBoard';
import { STUDENT_APP_PATH, STUDENT_PATH, STUDENT_SESSION_COOKIE } from '@/lib/students';

/** El CRM no existe para quien no entre por el enlace secreto: 404 y sin indexar. */
export async function middleware(req: NextRequest) {
  // Zona privada de la bolsa de empleo: sin cookie de sesión, de vuelta al acceso sin cargar la página.
  // (La validez de la sesión la comprueba cada página contra la base de datos.)
  if (req.nextUrl.pathname.startsWith(OFFERS_PATH)) {
    if (!req.cookies.get(SESSION_COOKIE)?.value) return NextResponse.redirect(new URL(JOB_BOARD_PATH, req.url), 307);
    const res = NextResponse.next();
    res.headers.set('X-Robots-Tag', 'noindex, nofollow');
    res.headers.set('Cache-Control', 'private, no-store');
    return res;
  }
  // Espacio de alumno: igual que la bolsa, sin cookie no se carga la página
  if (req.nextUrl.pathname.startsWith(STUDENT_APP_PATH)) {
    if (!req.cookies.get(STUDENT_SESSION_COOKIE)?.value) return NextResponse.redirect(new URL(`${STUDENT_PATH}?entrar=1`, req.url), 307);
    const res = NextResponse.next();
    res.headers.set('X-Robots-Tag', 'noindex, nofollow');
    res.headers.set('Cache-Control', 'private, no-store');
    return res;
  }
  if (!gateEnabled() || !isGated(req.nextUrl.pathname)) return NextResponse.next();

  if (await verifyGate(req.cookies.get(GATE_COOKIE)?.value)) {
    const res = NextResponse.next();
    res.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
    res.headers.set('Cache-Control', 'private, no-store');
    return res;
  }

  const res = NextResponse.rewrite(new URL('/_gate-404', req.url), { status: 404 });
  res.headers.set('X-Robots-Tag', 'noindex, nofollow');
  return res;
}

export const config = {
  matcher: ['/alumni/bolsa-de-empleo/ofertas/:path*', '/alumnos/mi-solicitud/:path*', '/auth/:path*', '/portal/:path*', '/api/auth-config', '/api/auth/login', '/api/auth/passkey/:path*'],
};
