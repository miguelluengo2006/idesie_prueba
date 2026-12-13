import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { isValidUUID } from '@/lib/validation';
import { isOfferVisible, offerFromRow } from '@/lib/jobBoard';
import { currentMember, guardJobBoardPost } from '@/lib/jobBoardServer';

// POST /api/alumni/offers/:id/apply { message } → «Me interesa»: guarda la candidatura (una por persona y oferta)
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const blocked = await guardJobBoardPost(req);
  if (blocked) return blocked;
  const session = await currentMember();
  if (!session) return NextResponse.json({ error: 'Tu sesión ha caducado. Vuelve a entrar.' }, { status: 401 });
  const { id } = await params;
  if (!isValidUUID(id)) return NextResponse.json({ error: 'Oferta no encontrada' }, { status: 404 });
  const { data: row } = await supabaseAdmin.from('job_offers').select('*').eq('id', id).maybeSingle();
  if (!row || !isOfferVisible(offerFromRow(row))) return NextResponse.json({ error: 'Esta oferta ya no está disponible.' }, { status: 404 });

  const body = await req.json().catch(() => null);
  const message = typeof body?.message === 'string' ? body.message.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, 2000) : '';
  const { error } = await supabaseAdmin.from('job_applications').insert({ offer_id: id, member_id: session.member.id, message });
  if (error && error.code !== '23505') return NextResponse.json({ error: 'No se pudo guardar. Inténtalo de nuevo.' }, { status: 500 });
  return NextResponse.json({ ok: true, already: error?.code === '23505' });
}
