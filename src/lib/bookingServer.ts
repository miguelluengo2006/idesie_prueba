import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { BOOKING_DAYS_AHEAD, DEFAULT_AVAILABILITY, freeSlots, sanitizeAvailability, type Availability } from '@/lib/booking';

/** La web atiende a una sola escuela: el primer perfil creado es el dueño (igual que el formulario de contacto). */
export async function agencyOwner(): Promise<{ id: string; business_name: string | null } | null> {
  const { data } = await supabaseAdmin.from('profiles').select('id, business_name').order('created_at', { ascending: true }).limit(1).maybeSingle();
  return data || null;
}

/** Horario guardado desde el CRM; si aún no hay ninguno, el de por defecto. */
export async function loadAvailability(ownerId: string): Promise<Availability> {
  const { data } = await supabaseAdmin.from('booking_settings').select('weekly, blocked_dates').eq('owner_id', ownerId).maybeSingle();
  if (!data) return DEFAULT_AVAILABILITY;
  return sanitizeAvailability({ weekly: data.weekly, blockedDates: data.blocked_dates });
}

export async function saveAvailability(ownerId: string, avail: Availability): Promise<boolean> {
  const { error } = await supabaseAdmin
    .from('booking_settings')
    .upsert({ owner_id: ownerId, weekly: avail.weekly, blocked_dates: avail.blockedDates, updated_at: new Date().toISOString() });
  if (error) console.error('booking: could not save availability', error);
  return !error;
}

/** Instantes (ms) ya reservados en el periodo que se ofrece. `exceptLeadId`: la llamada que se está cambiando no se cuenta. */
export async function takenSlots(ownerId: string, exceptLeadId?: string, now: Date = new Date()): Promise<Set<number>> {
  const until = new Date(now.getTime() + (BOOKING_DAYS_AHEAD + 2) * 86400000).toISOString();
  let q = supabaseAdmin
    .from('leads')
    .select('id, call_at')
    .eq('owner_id', ownerId)
    .neq('status', 'lost')
    .not('call_at', 'is', null)
    .gte('call_at', new Date(now.getTime() - 86400000).toISOString())
    .lte('call_at', until)
    .limit(2000);
  if (exceptLeadId) q = q.neq('id', exceptLeadId);
  const { data } = await q;
  return new Set((data || []).map((r: { call_at: string }) => new Date(r.call_at).getTime()));
}

/** Huecos libres ahora mismo para la escuela. */
export async function currentFreeSlots(ownerId: string, exceptLeadId?: string, now: Date = new Date()): Promise<string[]> {
  const [avail, taken] = await Promise.all([loadAvailability(ownerId), takenSlots(ownerId, exceptLeadId, now)]);
  return freeSlots(now, avail, taken);
}

/** Enlace personal para ver, cambiar o cancelar la llamada (y para reservarla desde el email de bienvenida). */
export function manageCallUrl(siteOrigin: string, leadId: string, token: string): string {
  return `${siteOrigin.replace(/\/$/, '')}/llamada/${leadId}?t=${token}`;
}
