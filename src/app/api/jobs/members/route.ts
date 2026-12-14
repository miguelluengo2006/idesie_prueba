import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { agencyUser } from '@/lib/routeAuth';
import { memberFromRow, parseMemberList } from '@/lib/jobBoard';

// GET /api/jobs/members → personas con acceso a la bolsa
export async function GET(req: NextRequest) {
  const auth = await agencyUser(req);
  if ('error' in auth) return auth.error;
  const { data, error } = await supabaseAdmin.from('job_board_members').select('*').order('created_at', { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ members: (data || []).map(memberFromRow) });
}

// POST /api/jobs/members { list, kind, program } → dar acceso a una lista pegada (una persona por línea)
export async function POST(req: NextRequest) {
  const auth = await agencyUser(req, { write: true });
  if ('error' in auth) return auth.error;
  const body = await req.json().catch(() => null);
  const { members, invalid } = parseMemberList(String(body?.list ?? ''));
  if (members.length === 0) return NextResponse.json({ error: 'No hay ningún email válido en la lista.', invalid }, { status: 400 });
  if (members.length > 2000) return NextResponse.json({ error: 'Como mucho 2.000 personas de una vez.' }, { status: 400 });
  const kind = body?.kind === 'alumno' ? 'alumno' : 'alumni';
  const program = typeof body?.program === 'string' ? body.program.trim().slice(0, 120) : '';
  // Dos tandas con las mismas columnas cada una (la API exige filas homogéneas): con nombre se actualiza el nombre;
  // sin nombre se conserva el que tuviera. En las dos se reactiva el acceso si estaba quitado.
  const now = new Date().toISOString();
  const common = { kind, active: true, updated_at: now, ...(program ? { program } : {}) };
  const withName = members.filter((m) => m.name).map((m) => ({ email: m.email, name: m.name, ...common }));
  const withoutName = members.filter((m) => !m.name).map((m) => ({ email: m.email, ...common }));
  let added = 0;
  for (const rows of [withName, withoutName]) {
    if (!rows.length) continue;
    const { data, error } = await supabaseAdmin.from('job_board_members').upsert(rows, { onConflict: 'email' }).select('id');
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    added += data?.length ?? 0;
  }
  return NextResponse.json({ added, invalid }, { status: 201 });
}
