import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { agencyUser } from '@/lib/routeAuth';
import { isValidUUID } from '@/lib/validation';
import { memberFromRow } from '@/lib/jobBoard';
import { revokeMemberSessions } from '@/lib/jobBoardServer';

type Ctx = { params: Promise<{ id: string }> };

// PATCH /api/jobs/members/:id { active, name, kind, program } → al quitar el acceso se cierran sus sesiones al momento
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const auth = await agencyUser(req, { write: true });
  if ('error' in auth) return auth.error;
  const { id } = await params;
  if (!isValidUUID(id)) return NextResponse.json({ error: 'Persona no válida' }, { status: 400 });
  const body = await req.json().catch(() => null);
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (typeof body?.active === 'boolean') patch.active = body.active;
  if (typeof body?.name === 'string') patch.name = body.name.trim().slice(0, 120);
  if (body?.kind === 'alumno' || body?.kind === 'alumni') patch.kind = body.kind;
  if (typeof body?.program === 'string') patch.program = body.program.trim().slice(0, 120);
  const { data, error } = await supabaseAdmin.from('job_board_members').update(patch).eq('id', id).select('*').maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: 'Persona no encontrada' }, { status: 404 });
  if (patch.active === false) await revokeMemberSessions(id);
  return NextResponse.json({ member: memberFromRow(data) });
}

// DELETE /api/jobs/members/:id → borrar del todo (sesiones, enlaces y candidaturas incluidas)
export async function DELETE(req: NextRequest, { params }: Ctx) {
  const auth = await agencyUser(req, { write: true });
  if ('error' in auth) return auth.error;
  const { id } = await params;
  if (!isValidUUID(id)) return NextResponse.json({ error: 'Persona no válida' }, { status: 400 });
  const { error } = await supabaseAdmin.from('job_board_members').delete().eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
