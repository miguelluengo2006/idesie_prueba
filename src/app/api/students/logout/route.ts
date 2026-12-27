import { NextRequest, NextResponse } from 'next/server';
import { guardJobBoardPost } from '@/lib/jobBoardServer';
import { STUDENT_SESSION_COOKIE } from '@/lib/students';
import { revokeStudentSession, studentCookieOptions } from '@/lib/studentsServer';

// POST /api/students/logout → cierra la sesión y borra la cookie
export async function POST(req: NextRequest) {
  const blocked = await guardJobBoardPost(req);
  if (blocked) return blocked;
  await revokeStudentSession(req.cookies.get(STUDENT_SESSION_COOKIE)?.value);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(STUDENT_SESSION_COOKIE, '', { ...studentCookieOptions(), maxAge: 0 });
  return res;
}
