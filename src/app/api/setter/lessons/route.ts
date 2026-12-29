import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { agencyUser } from '@/lib/routeAuth';
import { cleanLesson, learnFromConversations, type LearnResult } from '@/lib/setter/lessons';
import { checkRateLimit } from '@/lib/validation';

export const maxDuration = 60;
const FIELDS = 'id, body, why, source, status, created_at';

// GET /api/setter/lessons — propuestas pendientes y lo que Gisella ya aplica.
export async function GET(req: NextRequest) {
  const auth = await agencyUser(req);
  if ('error' in auth) return auth.error;
  const { data, error } = await supabaseAdmin.from('setter_lessons').select(FIELDS).eq('owner_id', auth.ownerId).neq('status', 'rejected').order('created_at', { ascending: false }).limit(100);
  if (error) return NextResponse.json({ error: 'No se ha podido cargar.' }, { status: 500 });
  return NextResponse.json({ lessons: data || [] });
}

// POST /api/setter/lessons  { body } enseña algo a Gisella (queda aprobado) · { analyse: true } repasa las conversaciones ahora.
export async function POST(req: NextRequest) {
  const auth = await agencyUser(req, { write: true });
  if ('error' in auth) return auth.error;
  const body = await req.json().catch(() => null);
  if (body?.analyse === true) {
    if (!checkRateLimit(`setter-learn:${auth.ownerId}`, 3, 10 * 60 * 1000).allowed) return NextResponse.json({ error: 'Acabas de repasarlas. Espera unos minutos.' }, { status: 429 });
    const r: LearnResult = await learnFromConversations(supabaseAdmin, auth.ownerId).catch((e) => (console.error('setter lessons', e), { ok: false as const, error: 'No se han podido repasar las conversaciones. Inténtalo en un rato.' }));
    if ('error' in r) return NextResponse.json({ error: r.error }, { status: 502 });
    return NextResponse.json(r);
  }
  const text = cleanLesson(body?.body);
  if (!text) return NextResponse.json({ error: 'Escribe una indicación de 12 a 260 caracteres, sin enlaces, emails ni teléfonos.' }, { status: 400 });
  const { data, error } = await supabaseAdmin.from('setter_lessons').insert({ owner_id: auth.ownerId, body: text, source: 'team', status: 'approved' }).select(FIELDS).single();
  if (error) return NextResponse.json({ error: 'No se ha podido guardar.' }, { status: 500 });
  return NextResponse.json({ lesson: data });
}
