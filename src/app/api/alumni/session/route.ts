import { NextRequest, NextResponse } from 'next/server';
import { getClientIp, reportSuspicious } from '@/lib/security';
import { checkRateLimit } from '@/lib/validation';
import { SESSION_COOKIE } from '@/lib/jobBoard';
import { guardJobBoardPost, redeemLoginToken, sessionCookieOptions } from '@/lib/jobBoardServer';

// POST /api/alumni/session { token } → canjea el enlace del email por una sesión (cookie HttpOnly)
export async function POST(req: NextRequest) {
  const blocked = await guardJobBoardPost(req);
  if (blocked) return blocked;
  const ip = getClientIp(req.headers);
  if (!checkRateLimit(`bolsa-session:${ip}`, 10, 10 * 60_000).allowed) {
    await reportSuspicious({ ip, kind: 'rate_limited', path: '/api/alumni/session', userAgent: req.headers.get('user-agent') });
    return NextResponse.json({ error: 'Demasiados intentos. Espera unos minutos.' }, { status: 429 });
  }
  const body = await req.json().catch(() => null);
  const session = await redeemLoginToken(String(body?.token ?? ''), { ip, userAgent: req.headers.get('user-agent') }).catch(() => null);
  if (!session) {
    // Enlaces falsos repetidos = alguien probando: cuenta como intento fallido (6 en 15 min bloquean la IP)
    await reportSuspicious({ ip, kind: 'login_failed', path: '/api/alumni/session', userAgent: req.headers.get('user-agent'), detail: 'bolsa de empleo' });
    return NextResponse.json({ error: 'El enlace no es válido o ha caducado.' }, { status: 400 });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, session.sessionToken, sessionCookieOptions(session.maxAgeMs));
  res.headers.set('Cache-Control', 'no-store');
  return res;
}
