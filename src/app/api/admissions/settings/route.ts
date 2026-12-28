import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { agencyUser } from '@/lib/routeAuth';
import { isUuid } from '@/lib/students';
import { loadRequirements, loadTransferDetails } from '@/lib/studentsServer';

// GET /api/admissions/settings → documentos que se piden y datos de la transferencia
export async function GET(req: NextRequest) {
  const auth = await agencyUser(req);
  if ('error' in auth) return auth.error;
  const [requirements, transferDetails] = await Promise.all([loadRequirements(auth.ownerId), loadTransferDetails(auth.ownerId)]);
  return NextResponse.json({ requirements, transferDetails });
}

// POST /api/admissions/settings { requirements: [{ id?, label, help, required }], transferDetails } → guarda la lista en ese orden
export async function POST(req: NextRequest) {
  const auth = await agencyUser(req, { write: true });
  if ('error' in auth) return auth.error;
  const body = await req.json().catch(() => null);
  const list = Array.isArray(body?.requirements) ? body.requirements.slice(0, 40) : null;
  if (!list) return NextResponse.json({ error: 'Lista no válida' }, { status: 400 });
  const clean = list.map((r: any, i: number) => ({
    id: isUuid(r?.id) ? r.id : null,
    label: String(r?.label ?? '').trim().slice(0, 120),
    help: String(r?.help ?? '').trim().slice(0, 600),
    required: r?.required !== false,
    modality: ['presencial', 'online'].includes(r?.modality) ? r.modality : 'all',
    position: i,
  }));
  if (clean.some((r: any) => r.label.length < 2)) return NextResponse.json({ error: 'Cada documento necesita un nombre.' }, { status: 400 });
  const existing = await loadRequirements(auth.ownerId, false);
  const now = new Date().toISOString();
  const keep = new Set<string>();
  for (const r of clean) {
    if (r.id && existing.some((e) => e.id === r.id)) {
      keep.add(r.id);
      await supabaseAdmin.from('student_doc_requirements').update({ label: r.label, help: r.help, required: r.required, modality: r.modality, position: r.position, active: true, updated_at: now }).eq('id', r.id);
    } else {
      const { data } = await supabaseAdmin.from('student_doc_requirements').insert({ owner_id: auth.ownerId, label: r.label, help: r.help, required: r.required, modality: r.modality, position: r.position }).select('id').single();
      if (data) keep.add(data.id);
    }
  }
  // Los que se quitan se desactivan (los documentos ya subidos se conservan)
  const drop = existing.filter((e) => e.active && !keep.has(e.id)).map((e) => e.id);
  if (drop.length) await supabaseAdmin.from('student_doc_requirements').update({ active: false, updated_at: now }).in('id', drop);
  if (typeof body?.transferDetails === 'string') {
    await supabaseAdmin.from('student_settings').upsert({ owner_id: auth.ownerId, transfer_details: body.transferDetails.trim().slice(0, 1500), updated_at: now });
  }
  return NextResponse.json({ ok: true, requirements: await loadRequirements(auth.ownerId) });
}
