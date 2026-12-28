/**
 * Conexión con el Campus Virtual (Moodle) para abrir y cerrar el acceso a un curso.
 * Suspender la matrícula NO borra notas ni progreso. Necesita un servicio web de Moodle con estas funciones:
 *   core_user_get_users_by_field · enrol_manual_enrol_users · core_enrol_get_users_courses
 * Variables: MOODLE_TOKEN, MOODLE_COURSE_IDS (ids separados por comas) y, si cambia, MOODLE_URL.
 */
const STUDENT_ROLE = 5;

function config() {
  const token = (process.env.MOODLE_TOKEN || '').trim();
  const courses = (process.env.MOODLE_COURSE_IDS || '').split(',').map((c) => Number(c.trim())).filter((n) => Number.isInteger(n) && n > 0);
  const url = (process.env.MOODLE_URL || 'https://aula.idesie.com').trim().replace(/\/$/, '');
  return token && courses.length && url.startsWith('https://') ? { token, courses, url } : null;
}
export const moodleConfigured = () => config() !== null;

async function call<T>(fn: string, params: Record<string, string>): Promise<T> {
  const c = config();
  if (!c) throw new Error('Moodle no está conectado.');
  const res = await fetch(`${c.url}/webservice/rest/server.php`, {
    method: 'POST',
    body: new URLSearchParams({ wstoken: c.token, wsfunction: fn, moodlewsrestformat: 'json', ...params }),
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) throw new Error(`Moodle ha respondido con un error (${res.status}).`);
  const data = await res.json();
  // Moodle devuelve sus errores con código 200
  if (data && typeof data === 'object' && 'exception' in data) throw new Error(`Moodle: ${data.message || data.errorcode || 'error'}`);
  return data as T;
}

/** Abre o suspende la matrícula y comprueba que ha surtido efecto. Lanza un error con el motivo si no se pudo. */
export async function setMoodleAccess(email: string, open: boolean): Promise<void> {
  const c = config();
  if (!c) throw new Error('Moodle no está conectado.');
  const users = await call<{ id: number; email?: string }[]>('core_user_get_users_by_field', { field: 'email', 'values[0]': email });
  if (users.length !== 1) throw new Error(users.length ? `Hay varias cuentas con ${email} en el campus.` : `No hay ninguna cuenta con ${email} en el campus.`);
  const userId = users[0].id;
  const params: Record<string, string> = {};
  c.courses.forEach((course, i) => {
    params[`enrolments[${i}][roleid]`] = String(STUDENT_ROLE);
    params[`enrolments[${i}][userid]`] = String(userId);
    params[`enrolments[${i}][courseid]`] = String(course);
    params[`enrolments[${i}][suspend]`] = open ? '0' : '1';
  });
  await call('enrol_manual_enrol_users', params);
  // Solo devuelve cursos con matrícula activa: si está apuntado por otra vía, suspender la manual no le cierra el curso
  const active = new Set((await call<{ id: number }[]>('core_enrol_get_users_courses', { userid: String(userId) })).map((x) => x.id));
  const wrong = c.courses.filter((id) => active.has(id) !== open);
  if (wrong.length) throw new Error(`El campus no ha aplicado el cambio en el curso ${wrong.join(', ')}. Revísalo en Moodle.`);
}
