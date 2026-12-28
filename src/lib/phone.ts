/**
 * Número de WhatsApp en formato internacional (solo cifras, con prefijo de país) o null si no se puede saber.
 * Sin «+» ni «00» solo damos por bueno un móvil español (9 cifras que empiezan por 6 o 7): un número de 10 cifras
 * puede ser de Colombia o de México, y escribir al país equivocado sería escribir a un desconocido.
 * Sin dependencias de servidor: lo usa también el formulario de la landing.
 */
export function waRecipient(phone: string | null | undefined): string | null {
  const raw = (phone || '').trim();
  let digits = raw.replace(/\D/g, '');
  if (!digits) return null;
  if (digits.startsWith('00')) digits = digits.slice(2);
  else if (!raw.startsWith('+')) {
    // Sin prefijo: solo nos fiamos de un móvil español (9 cifras que empiezan por 6 o 7)
    if (digits.length === 9 && /^[67]/.test(digits)) digits = `34${digits}`;
    else if (!(digits.length >= 11 && digits.length <= 15)) return null;
  }
  // Ningún prefijo de país empieza por 0: es un número escrito como se marca dentro de su país (011…)
  if (digits.startsWith('0')) return null;
  // Con prefijo escrito basta con 9 cifras (Andorra: 376 + 6)
  return digits.length >= (/^(\+|00)/.test(raw) ? 9 : 10) && digits.length <= 15 ? digits : null;
}
