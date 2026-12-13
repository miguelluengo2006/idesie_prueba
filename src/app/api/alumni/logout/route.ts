import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE } from '@/lib/jobBoard';
import { guardJobBoardPost, revokeSession, sessionCookieOptions } from '@/lib/jobBoardServer';

// POST /api/alumni/logout → cierra la sesión en el servidor y borra la cookie
export async function POST(req: NextRequest) {
  const blocked = await guardJobBoardPost(req);
  if (blocked) return blocked;
  await revokeSession(req.cookies.get(SESSION_COOKIE)?.value);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, '', sessionCookieOptions(0));
  return res;
}
