import type { SupabaseClient } from '@supabase/supabase-js';
import { autoDiscardNote, shouldAutoDiscard } from '@/lib/leadActions';

/**
 * Descarta los leads abiertos que llevan una semana sin ninguna actualización (ver leadActions.ts).
 * Se ejecuta al abrir el panel de leads: así la lista siempre está al día sin depender de tareas programadas.
 * Devuelve cuántos se han descartado. Nunca lanza: si falla, el panel carga igual.
 */
export async function runAutoDiscard(supabase: SupabaseClient, ownerId: string, now = new Date()): Promise<number> {
  try {
    const { data } = await supabase
      .from('leads')
      .select('id, status, notes, created_at, updated_at, last_contact_at, next_action_at, call_at, contact_attempts, answers')
      .eq('owner_id', ownerId)
      .in('status', ['new', 'contacted', 'admission', 'call', 'followup']);
    const stale = (data || []).filter((l: any) => shouldAutoDiscard(l, now.getTime()));
    let done = 0;
    for (const l of stale as any[]) {
      const { error } = await supabase
        .from('leads')
        .update({ status: 'lost', notes: autoDiscardNote(l.notes, now), next_action_at: null, updated_at: now.toISOString() })
        .eq('id', l.id)
        .eq('status', l.status); // si alguien lo acaba de mover, no se pisa
      if (!error) done += 1;
    }
    return done;
  } catch (e) {
    console.error('autoDiscard failed', e);
    return 0;
  }
}
