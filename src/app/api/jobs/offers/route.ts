import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { agencyUser } from '@/lib/routeAuth';
import { offerFromRow, offerRowFromBody } from '@/lib/jobBoard';

// GET /api/jobs/offers → ofertas con sus candidaturas (persona, email y mensaje)
export async function GET(req: NextRequest) {
  const auth = await agencyUser(req);
  if ('error' in auth) return auth.error;
  const [{ data, error }, { data: apps }] = await Promise.all([
    supabaseAdmin.from('job_offers').select('*').order('created_at', { ascending: false }),
    supabaseAdmin.from('job_applications').select('id, offer_id, message, created_at, job_board_members(name, email, kind, program)').order('created_at', { ascending: false }),
  ]);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const byOffer = new Map<string, unknown[]>();
  for (const a of apps || []) {
    const m = (a as any).job_board_members || {};
    const list = byOffer.get(a.offer_id) || [];
    list.push({ id: a.id, message: a.message, createdAt: a.created_at, name: m.name || '', email: m.email || '', kind: m.kind || '', program: m.program || '' });
    byOffer.set(a.offer_id, list);
  }
  return NextResponse.json({ offers: (data || []).map((r) => ({ ...offerFromRow(r), applications: byOffer.get(r.id) || [] })) });
}

// POST /api/jobs/offers → crear oferta
export async function POST(req: NextRequest) {
  const auth = await agencyUser(req, { write: true });
  if ('error' in auth) return auth.error;
  const v = offerRowFromBody(await req.json().catch(() => null));
  if ('error' in v) return NextResponse.json({ error: v.error }, { status: 400 });
  const row = { ...v.row, created_by: auth.userId, published_at: v.row.status === 'published' ? new Date().toISOString() : null };
  const { data, error } = await supabaseAdmin.from('job_offers').insert(row).select('*').single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ offer: offerFromRow(data) }, { status: 201 });
}
