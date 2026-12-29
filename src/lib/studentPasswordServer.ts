/** Contraseña del espacio de alumno, solo servidor: cifrado, comprobación y cambio. */
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { hashToken } from '@/lib/jobBoardServer';
import { STUDENT_LOGIN_TTL_MS, STUDENT_SESSION_COOKIE, isStudentToken } from '@/lib/students';
import { normPassword } from '@/lib/studentPassword';

const N = 2 ** 15;
const R = 8;
const P = 3;
const LEN = 32;

const derive = (password: string, salt: Buffer, n: number, r: number, p: number) =>
  new Promise<Buffer>((ok, ko) => scrypt(normPassword(password), salt, LEN, { N: n, r, p, maxmem: 128 * 1024 * 1024 }, (e, key) => (e ? ko(e) : ok(key))));

/** Los parámetros van con el resumen para poder subirlos más adelante sin invalidar las contraseñas. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return ['scrypt', N, R, P, salt.toString('base64url'), (await derive(password, salt, N, R, P)).toString('base64url')].join('$');
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [kind, n, r, p, salt, key] = stored.split('$');
  if (kind !== 'scrypt' || !key) return false;
  const want = Buffer.from(key, 'base64url');
  const got = await derive(password, Buffer.from(salt, 'base64url'), +n, +r, +p);
  return want.length === got.length && timingSafeEqual(want, got);
}

/** Comprueba la contraseña gastando un intento. Sin cuenta, sin contraseña o bloqueada tarda lo mismo y da lo mismo: false. */
export async function checkStudentPassword(studentId: string | null, password: string): Promise<boolean> {
  let hash: string | null = null;
  if (studentId) {
    const { data, error } = await supabaseAdmin.rpc('student_password_try', { p_student: studentId });
    if (error) throw new Error(error.message);
    hash = (data as { hash: string }[] | null)?.[0]?.hash ?? null;
  }
  if (!hash) {
    await derive(password, Buffer.alloc(16), N, R, P);
    return false;
  }
  if (!(await verifyPassword(password, hash))) return false;
  await supabaseAdmin.from('student_passwords').update({ tries: 0 }).eq('student_id', studentId);
  return true;
}

export async function hasStudentPassword(studentId: string): Promise<boolean> {
  const { data } = await supabaseAdmin.from('student_passwords').select('student_id').eq('student_id', studentId).maybeSingle();
  return !!data;
}

/** ¿Acaba de entrar con el enlace de su email? Entonces puede poner otra contraseña sin escribir la anterior. */
export async function cameFromFreshLink(): Promise<boolean> {
  const token = (await cookies()).get(STUDENT_SESSION_COOKIE)?.value;
  if (!isStudentToken(token)) return false;
  const { data } = await supabaseAdmin.from('student_sessions').select('via, created_at').eq('token_hash', hashToken(token)).maybeSingle();
  return data?.via === 'link' && Date.now() - new Date(data.created_at).getTime() < STUDENT_LOGIN_TTL_MS;
}

/** Guarda la contraseña y cierra todo lo demás: las otras sesiones y los enlaces que aún no se hayan usado. */
export async function saveStudentPassword(studentId: string, password: string): Promise<void> {
  const now = new Date().toISOString();
  const { error } = await supabaseAdmin.from('student_passwords').upsert({ student_id: studentId, hash: await hashPassword(password), tries: 0, updated_at: now });
  if (error) throw new Error(error.message);
  const token = (await cookies()).get(STUDENT_SESSION_COOKIE)?.value ?? '';
  const [s, t] = await Promise.all([
    supabaseAdmin.from('student_sessions').update({ revoked_at: now }).eq('student_id', studentId).is('revoked_at', null).neq('token_hash', hashToken(token)),
    supabaseAdmin.from('student_login_tokens').update({ used_at: now }).eq('student_id', studentId).is('used_at', null),
  ]);
  if (s.error || t.error) throw new Error((s.error || t.error)!.message);
}
