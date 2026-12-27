/** Piezas comunes de las rutas del espacio de alumnos. */
import { NextResponse } from 'next/server';
import { guardJobBoardPost } from '@/lib/jobBoardServer';
import { currentStudent, latestApplicationOf, type ApplicationRow, type Student } from '@/lib/studentsServer';

export const siteOf = (req: Request) => (process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin).replace(/\/$/, '');

/** Alumno con sesión y su solicitud. Para los POST, además exige que la petición venga de esta web. */
export async function studentContext(req: Request, opts: { post?: boolean } = {}): Promise<{ error: Response } | { student: Student; app: ApplicationRow }> {
  if (opts.post) {
    const blocked = await guardJobBoardPost(req);
    if (blocked) return { error: blocked };
  }
  const student = await currentStudent();
  if (!student) return { error: NextResponse.json({ error: 'Tu sesión ha caducado. Vuelve a entrar con tu email.' }, { status: 401 }) };
  const app = await latestApplicationOf(student.id);
  if (!app) return { error: NextResponse.json({ error: 'No tienes ninguna solicitud abierta.' }, { status: 404 }) };
  return { student, app };
}
