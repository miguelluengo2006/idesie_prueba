import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { agencyUser } from '@/lib/routeAuth';
import { docsProgress, modalityOf, reqsFor, paymentsSummary, type StudentDocument, type StudentPayment } from '@/lib/students';
import { loadAllRequirements } from '@/lib/studentsServer';

// GET /api/admissions → solicitudes de plaza con su avance de documentos y pagos
export async function GET(req: NextRequest) {
  const auth = await agencyUser(req);
  if ('error' in auth) return auth.error;
  const { data: apps, error } = await supabaseAdmin
    .from('student_applications')
    .select('id, status, source, program, doc_ids, cohort_id, lead_id, country, created_at, updated_at, submitted_at, students!inner(name, email, phone, last_login_at)')
    .eq('owner_id', auth.ownerId)
    .order('updated_at', { ascending: false })
    .limit(500);
  if (error) return NextResponse.json({ error: 'No se pudieron cargar las solicitudes' }, { status: 500 });
  const ids = (apps || []).map((a: any) => a.id);
  const [reqs, docs, pays, cohorts] = await Promise.all([
    loadAllRequirements(auth.ownerId),
    ids.length ? supabaseAdmin.from('student_documents').select('id, application_id, requirement_id, status, created_at, label, file_name, mime, size_bytes, review_note, reviewed_at').in('application_id', ids) : Promise.resolve({ data: [] }),
    ids.length ? supabaseAdmin.from('student_payments').select('id, application_id, concept, amount_cents, due_date, reference, status, method, receipt_name, paid_at, created_at').in('application_id', ids) : Promise.resolve({ data: [] }),
    supabaseAdmin.from('cohorts').select('id, name, starts_at').eq('owner_id', auth.ownerId).order('starts_at'),
  ]);
  const today = new Date().toISOString().slice(0, 10);
  const byApp = <T extends { application_id: string }>(rows: T[] | null, id: string) => (rows || []).filter((r) => r.application_id === id);
  const list = (apps || []).map((a: any) => {
    const d = byApp((docs.data || []) as any[], a.id) as unknown as StudentDocument[];
    const p = byApp((pays.data || []) as any[], a.id) as unknown as StudentPayment[];
    const prog = docsProgress(reqsFor(reqs, a), d);
    const pay = paymentsSummary(p, today);
    return {
      id: a.id,
      status: a.status,
      source: a.source,
      modality: modalityOf(a.program),
      cohortId: a.cohort_id,
      leadId: a.lead_id,
      country: a.country,
      createdAt: a.created_at,
      updatedAt: a.updated_at,
      submittedAt: a.submitted_at,
      name: a.students.name,
      email: a.students.email,
      phone: a.students.phone,
      lastLoginAt: a.students.last_login_at,
      docs: { required: prog.required, uploaded: prog.uploaded, approved: prog.approved, toReview: d.filter((x) => x.status === 'pending').length },
      pay: { total: pay.totalCents, paid: pay.paidCents, overdue: pay.overdue, toConfirm: pay.awaitingConfirmation },
    };
  });
  return NextResponse.json({ applications: list, cohorts: cohorts.data || [] });
}
