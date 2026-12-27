import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { agencyUser } from '@/lib/routeAuth';
import { isUuid } from '@/lib/students';
import { afterPaymentPaid, syncLeadFromApplication } from '@/lib/studentsServer';

// PATCH /api/admissions/payments/:pid { action: 'mark_paid'|'reject_receipt'|'cancel' } → el equipo confirma o anula un pago
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ pid: string }> }) {
  const auth = await agencyUser(req, { write: true });
  if ('error' in auth) return auth.error;
  const { pid } = await params;
  if (!isUuid(pid)) return NextResponse.json({ error: 'No encontrado' }, { status: 404 });
  const { data: pay } = await supabaseAdmin.from('student_payments').select('id, status, application_id, student_applications!inner(owner_id)').eq('id', pid).maybeSingle();
  if (!pay || (pay as any).student_applications.owner_id !== auth.ownerId) return NextResponse.json({ error: 'No encontrado' }, { status: 404 });
  const body = await req.json().catch(() => null);
  const now = new Date().toISOString();
  const { data: who } = await supabaseAdmin.auth.admin.getUserById(auth.userId);
  const by = who?.user?.email || 'equipo';
  if (body?.action === 'mark_paid') {
    if (pay.status === 'paid') return NextResponse.json({ ok: true });
    await supabaseAdmin.from('student_payments').update({ status: 'paid', paid_at: now, confirmed_by: by, method: pay.status === 'receipt_uploaded' ? 'transfer' : 'other', updated_at: now }).eq('id', pid);
    const site = (process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin).replace(/\/$/, '');
    await afterPaymentPaid(pay.application_id, pid, site);
    return NextResponse.json({ ok: true });
  }
  if (body?.action === 'reject_receipt') {
    if (pay.status !== 'receipt_uploaded') return NextResponse.json({ error: 'No hay justificante pendiente' }, { status: 409 });
    await supabaseAdmin.from('student_payments').update({ status: 'pending', updated_at: now }).eq('id', pid);
    return NextResponse.json({ ok: true });
  }
  if (body?.action === 'cancel') {
    if (pay.status === 'paid') return NextResponse.json({ error: 'Un pago cobrado no se anula aquí.' }, { status: 409 });
    await supabaseAdmin.from('student_payments').update({ status: 'cancelled', updated_at: now }).eq('id', pid);
    await syncLeadFromApplication(pay.application_id);
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: 'Acción no válida' }, { status: 400 });
}
