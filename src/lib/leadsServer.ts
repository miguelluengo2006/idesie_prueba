import { supabaseAdmin } from '@/lib/supabaseAdmin';

/** Todos los leads, cada uno con su último mensaje de WhatsApp y cuántos hay (quién espera respuesta sale de ahí). */
export async function loadLeadsWithChat(ownerId: string): Promise<any[]> {
  const [{ data, error }, { data: msgs }] = await Promise.all([
    supabaseAdmin.from('leads').select('*').eq('owner_id', ownerId).order('created_at', { ascending: false }),
    supabaseAdmin.from('wa_messages').select('lead_id, direction, author, body, status, created_at').eq('owner_id', ownerId).order('created_at', { ascending: false }).limit(5000),
  ]);
  if (error) throw new Error(error.message);
  const last = new Map<string, any>();
  const count = new Map<string, number>();
  for (const m of msgs || []) {
    if (!m.lead_id) continue;
    if (!last.has(m.lead_id)) last.set(m.lead_id, { direction: m.direction, author: m.author, body: String(m.body || '').slice(0, 240), status: m.status, created_at: m.created_at });
    count.set(m.lead_id, (count.get(m.lead_id) || 0) + 1);
  }
  return (data || []).map((l) => ({ ...l, wa_last: last.get(l.id) || null, wa_count: count.get(l.id) || 0 }));
}
