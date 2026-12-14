import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { agencyUser } from '@/lib/routeAuth';
import { isValidUUID } from '@/lib/validation';
import { offerFromRow, offerRowFromBody } from '@/lib/jobBoard';
import { companyPublishedEmail, sendJobMail } from '@/lib/jobBoardServer';

type Ctx = { params: Promise<{ id: string }> };

// PATCH /api/jobs/offers/:id → editar (al publicar por primera vez se guarda la fecha de publicación)
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const auth = await agencyUser(req, { write: true });
  if ('error' in auth) return auth.error;
  const { id } = await params;
  if (!isValidUUID(id)) return NextResponse.json({ error: 'Oferta no válida' }, { status: 400 });
  const { data: current } = await supabaseAdmin.from('job_offers').select('published_at, status, source, contact_email, contact_name').eq('id', id).maybeSingle();
  if (!current) return NextResponse.json({ error: 'Oferta no encontrada' }, { status: 404 });
  const v = offerRowFromBody(await req.json().catch(() => null));
  if ('error' in v) return NextResponse.json({ error: v.error }, { status: 400 });
  const row = { ...v.row, ...(v.row.status === 'published' && !current.published_at ? { published_at: new Date().toISOString() } : {}) };
  const { data, error } = await supabaseAdmin.from('job_offers').update(row).eq('id', id).select('*').single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  // Primera publicación de una oferta enviada por una empresa: se le avisa
  if (current.source === 'empresa' && current.contact_email && !current.published_at && data.status === 'published') {
    await sendJobMail(current.contact_email, companyPublishedEmail({ title: data.title, contactName: current.contact_name || '' }));
  }
  return NextResponse.json({ offer: offerFromRow(data) });
}

// DELETE /api/jobs/offers/:id → borrar (con sus candidaturas)
export async function DELETE(req: NextRequest, { params }: Ctx) {
  const auth = await agencyUser(req, { write: true });
  if ('error' in auth) return auth.error;
  const { id } = await params;
  if (!isValidUUID(id)) return NextResponse.json({ error: 'Oferta no válida' }, { status: 400 });
  const { error } = await supabaseAdmin.from('job_offers').delete().eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
