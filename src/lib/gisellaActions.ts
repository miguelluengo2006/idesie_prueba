import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { isLeadStatus } from '@/lib/admissions';
import { BOOKING_TZ, countryByCode, countryShortName, isValidTz } from '@/lib/booking';
import { cancelLeadInCalendly } from '@/lib/calendlyServer';
import { BOOKING_LEAD_FIELDS, dropMeet, madridLabel, notifyBooking, saveBooking, stampNow, type BookingLead } from '@/lib/bookingActions';
import type { LeadChange } from '@/lib/gisella';
import { applyLeadAction } from '@/lib/leadActions';
import { leadTimeZone } from '@/lib/setter/slots';

const FIELDS = 'id, name, phone, status, notes, next_action_at, last_contact_at, contact_attempts, setter_mode, updated_at';
/** Lo que se puede devolver a como estaba. */
const UNDO = ['status', 'notes', 'next_action_at', 'last_contact_at', 'contact_attempts', 'setter_mode', 'phone'] as const;
export type UndoState = { id: string; at: string; prev: Record<string, unknown> };
type Result = { ok: true; message: string } | { ok: false; error: string };

/** Cambia la ficha de un lead en nombre del equipo. Devuelve cómo estaba, para poder deshacerlo. */
export async function changeLead(ownerId: string, id: string, c: LeadChange, now = new Date()): Promise<{ name: string; undo: UndoState }> {
  const { data } = await supabaseAdmin.from('leads').select(FIELDS).eq('id', id).eq('owner_id', ownerId).maybeSingle();
  const l = data as any;
  if (!l) throw new Error('No hay nadie con ese id.');
  let notes: string | null = l.notes;
  const u: Record<string, unknown> = {};
  if (c.accion) {
    Object.assign(u, applyLeadAction({ status: l.status, notes, contact_attempts: l.contact_attempts ?? 0 }, { action: c.accion, detail: c.nota, days: c.dias }, now));
    notes = (u.notes as string) ?? notes;
  }
  if (c.etapa) {
    u.status = c.etapa;
    if (['lost', 'enrolled', 'paid'].includes(c.etapa)) u.next_action_at = null;
  }
  if (c.nota && !c.accion) u.notes = `${notes ? `${notes}\n` : ''}[${stampNow()}] ${c.nota}`;
  if (c.quien) u.setter_mode = c.quien === 'gisella' ? 'ai' : c.quien === 'equipo' ? 'human' : 'off';
  if (c.telefono) u.phone = c.telefono;
  if (!Object.keys(u).length) throw new Error('No has dicho qué cambiar.');
  const at = now.toISOString();
  const { data: done } = await supabaseAdmin.from('leads').update({ ...u, updated_at: at }).eq('id', id).eq('owner_id', ownerId).eq('updated_at', l.updated_at).select('id');
  if (!done?.length) throw new Error(`La ficha de ${l.name} ha cambiado mientras tanto. Vuelve a mirarla.`);
  return { name: l.name, undo: { id, at, prev: Object.fromEntries(UNDO.map((k) => [k, l[k] ?? null])) } };
}

/** Devuelve las fichas a como estaban. Las que alguien haya tocado después se dejan. */
export async function undoChanges(ownerId: string, list: unknown): Promise<Result> {
  if (!Array.isArray(list) || !list.length || list.length > 30) return { ok: false, error: 'No hay nada que deshacer.' };
  let back = 0;
  for (const s of list as UndoState[]) {
    if (typeof s?.id !== 'string' || typeof s.at !== 'string' || !isLeadStatus(s.prev?.status)) continue;
    // Solo lo que venía guardado: una tarjeta antigua sin teléfono no lo borra
    const prev = Object.fromEntries(UNDO.filter((k) => k in s.prev).map((k) => [k, s.prev[k] ?? null]));
    const { data } = await supabaseAdmin.from('leads').update({ ...prev, updated_at: new Date().toISOString() }).eq('id', s.id).eq('owner_id', ownerId).eq('updated_at', s.at).select('id');
    back += data?.length || 0;
  }
  const left = list.length - back;
  if (!back) return { ok: false, error: 'No se ha podido deshacer: alguien ha cambiado la ficha después.' };
  return { ok: true, message: left ? `Deshecho en ${back}. ${left === 1 ? 'Otra ficha ha cambiado' : `Otras ${left} han cambiado`} después y se queda${left === 1 ? '' : 'n'} como ${left === 1 ? 'está' : 'están'}.` : 'Deshecho.' };
}

const bookingLead = async (ownerId: string, id: string) => (await supabaseAdmin.from('leads').select(BOOKING_LEAD_FIELDS).eq('id', id).eq('owner_id', ownerId).maybeSingle()).data as BookingLead | null;

/** Reserva o cambia la llamada y avisa a la persona y al equipo, igual que desde la web. */
export async function bookCall(ownerId: string, id: string, inicio: string, site: string): Promise<Result> {
  const l = await bookingLead(ownerId, id);
  const at = new Date(inicio);
  if (!l || Number.isNaN(at.getTime())) return { ok: false, error: 'No se ha encontrado a esta persona o la hora.' };
  const { tz, country } = leadTimeZone(l);
  const prevAt = l.call_at;
  const r = await saveBooking(l, at, { tz, country, actor: 'team', site });
  if ('code' in r) return { ok: false, error: r.message };
  if (r.mode !== 'same') await notifyBooking(site, l, r.mode, at, prevAt, tz, countryShortName(country), 'team').catch((e) => console.error('Gisella: aviso de reserva', e));
  return { ok: true, message: `${r.mode === 'moved' ? 'Llamada cambiada' : 'Llamada reservada'}: ${madridLabel(at)}.${l.email ? ' Le llega la confirmación por email.' : ' No tenemos su email: avísale tú.'}` };
}

/** Cancela la llamada sin descartar a la persona, y la avisa. */
export async function cancelCall(ownerId: string, id: string, site: string): Promise<Result> {
  const l = await bookingLead(ownerId, id);
  if (!l?.call_at) return { ok: false, error: 'Esta persona ya no tiene ninguna llamada.' };
  const prev = l.call_at;
  const note = `[${stampNow()}] El equipo ha cancelado su llamada de ${madridLabel(prev)} (hora de Madrid).`;
  const now = new Date().toISOString();
  const { error } = await supabaseAdmin.from('leads').update({ call_at: null, notes: l.notes ? `${l.notes}\n${note}` : note, next_action_at: now, updated_at: now }).eq('id', id).eq('owner_id', ownerId);
  if (error) return { ok: false, error: 'No se ha podido cancelar. Inténtalo de nuevo.' };
  await dropMeet(l);
  await cancelLeadInCalendly(l, 'Cancelada por el equipo de admisiones');
  const tz = isValidTz(l.answers?.booking?.tz) ? l.answers.booking.tz : BOOKING_TZ;
  await notifyBooking(site, l, 'cancelled', null, prev, tz, countryShortName(countryByCode(l.answers?.booking?.country)), 'team').catch((e) => console.error('Gisella: aviso de cancelación', e));
  return { ok: true, message: `Llamada cancelada.${l.email ? ' Le llega un email.' : ' No tenemos su email: avísale tú.'}` };
}
