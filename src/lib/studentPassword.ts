/** Contraseña del espacio de alumno: reglas (compartidas con el formulario). El cifrado está en studentPasswordServer. */
export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 128;
export const normPassword = (v: unknown) => (typeof v === 'string' ? v.normalize('NFKC') : '');

const COMMON = ['1234567890', '0123456789', '0987654321', 'qwertyuiop', 'contraseña', 'contrasena', 'password', 'idesie', 'iloveyou', 'abcdefghij', 'asdfghjkl'];

/** Qué le falla a una contraseña nueva; null si vale. */
export function passwordProblem(input: unknown, email = ''): string | null {
  const p = normPassword(input);
  if (p.length < PASSWORD_MIN) return `Usa al menos ${PASSWORD_MIN} caracteres.`;
  if (p.length > PASSWORD_MAX) return `Usa como mucho ${PASSWORD_MAX} caracteres.`;
  const low = p.toLowerCase();
  if (new Set(low).size < 5) return 'Repite demasiado los mismos caracteres. Prueba con varias palabras.';
  // Una palabra muy usada con algún número detrás se adivina enseguida
  if (COMMON.some((c) => low.includes(c) && low.length - c.length < 6)) return 'Es demasiado fácil de adivinar. Prueba con varias palabras.';
  const user = email.toLowerCase().split('@')[0];
  if (user.length >= 4 && low.includes(user) && low.length - user.length < 6) return 'Se parece demasiado a tu email. Prueba con varias palabras.';
  return null;
}
