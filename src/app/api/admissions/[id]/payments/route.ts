import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { agencyUser } from '@/lib/routeAuth';
import { formatEurCents, isUuid, parseEurToCents, paymentReference } from '@/lib/students';
import { loadBundle, mailStudent, studentUpdateEmail } from '@/lib/studentsServer';

// POST /api/admissions/:id/payments { concept, amount, dueDate?, notify? } → nuevo pago para el alumno
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await agencyUser(req, { write: true });
  if ('error' in auth) return auth.error;
  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: 'No encontrada' }, { status: 404 });
  const b = await loadBundle(id);
  if (!b || b.app.owner_id !== auth.ownerId) return NextResponse.json({ error: 'No encontrada' }, { status: 404 });
  const body = await req.json().catch(() => null);
  const concept = String(body?.concept ?? '').trim().slice(0, 120);
  const cents = parseEurToCents(body?.amount);
  const dueDate = typeof body?.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.dueDate) ? body.dueDate : null;
  if (concept.length < 2) return NextResponse.json({ error: 'Escribe el concepto (por ejemplo, «Reserva de plaza»).' }, { status: 400 });
  if (!cents) return NextResponse.json({ error: 'Escribe un importe válido en euros.' }, { status: 400 });
  const { count } = await supabaseAdmin.from('student_payments').select('id', { count: 'exact', head: true }).eq('application_id', id);
  const { data, error } = await supabaseAdmin
    .from('student_payments')
    .insert({ application_id: id, concept, amount_cents: cents, due_date: dueDate, reference: paymentReference(id, (count ?? 0) + 1) })
    .select('id')
    .single();
  if (error) return NextResponse.json({ error: 'No se pudo crear el pago' }, { status: 500 });
  if (body?.notify !== false) {
    const site = (process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin).replace(/\/$/, '');
    const due = dueDate ? ` antes del ${new Date(`${dueDate}T00:00:00Z`).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', timeZone: 'UTC' })}` : '';
    await mailStudent(b.student.email, studentUpdateEmail(b.student.name, 'payment_added', `Tienes un pago de ${formatEurCents(cents)} (${concept})${due}.`, site));
  }
  return NextResponse.json({ ok: true, id: data.id });
}
