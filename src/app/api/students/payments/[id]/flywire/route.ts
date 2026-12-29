import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { STUDENT_PAY_PATH, isUuid } from '@/lib/students';
import { paymentFlywireUrl } from '@/lib/studentsServer';
import { siteOf, studentContext } from '@/lib/studentRoute';

// GET /api/students/payments/:id/flywire → lleva al pago en Flywire con el importe bloqueado
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: 'No encontrado' }, { status: 404 });
  const ctx = await studentContext(req);
  if ('error' in ctx) return NextResponse.redirect(new URL('/alumnos', req.url), 303);
  const { data: pay } = await supabaseAdmin.from('student_payments').select('id, application_id, status, amount_cents, reference').eq('id', id).maybeSingle();
  if (!pay || pay.application_id !== ctx.app.id || pay.status === 'paid' || pay.status === 'cancelled') return NextResponse.redirect(new URL(STUDENT_PAY_PATH, req.url), 303);
  return NextResponse.redirect(paymentFlywireUrl(pay, ctx.student, siteOf(req)), 303);
}
