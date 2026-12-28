/**
 * Llamadas ya pasadas de las que nadie ha apuntado cómo fueron. Que el lead esté en «Llamada» no basta: esa etapa
 * también la pone la reserva. Cuenta como apuntada si hay un contacto registrado después de la hora de la llamada.
 */
export const CALL_MARGIN_MS = 30 * 60000;
/** Pasado este tiempo deja de preguntarse: queda en el historial. */
export const LOG_WINDOW_DAYS = 21;

interface CallLead {
  status: string;
  call_at: string | null;
  last_contact_at?: string | null;
}

export function needsCallLog(l: CallLead, now = Date.now()): boolean {
  if (!l.call_at || ['lost', 'enrolled', 'paid'].includes(l.status)) return false;
  const at = Date.parse(l.call_at);
  if (at + CALL_MARGIN_MS >= now || now - at > LOG_WINDOW_DAYS * 86400000) return false;
  return !(l.last_contact_at && Date.parse(l.last_contact_at) > at);
}

export function callsToLog<T extends CallLead>(leads: T[], now = Date.now()): T[] {
  return leads.filter((l) => needsCallLog(l, now)).sort((a, b) => Date.parse(b.call_at!) - Date.parse(a.call_at!));
}
