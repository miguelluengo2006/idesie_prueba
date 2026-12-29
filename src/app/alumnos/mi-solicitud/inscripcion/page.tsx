import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import EnrolmentForm from '@/components/students/EnrolmentForm';
import StudentFrame from '@/components/students/StudentFrame';
import { cleanForm } from '@/lib/enrolForm';
import { loadStudentSpace } from '@/lib/studentSpace';
import { STUDENT_APP_PATH, canEditDocs, currentDocFor } from '@/lib/students';
import { requirementsOf } from '@/lib/studentsServer';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Solicitud de inscripción · Espacio de alumno',
  robots: { index: false, follow: false },
};

export default async function InscripcionPage() {
  const { student, space } = await loadStudentSpace();
  if (!space) redirect(STUDENT_APP_PATH);
  const { app, bundle, today, mustPay } = space;
  const [reqs, { data }] = await Promise.all([requirementsOf(app), supabaseAdmin.from('student_applications').select('form').eq('id', app.id).maybeSingle()]);
  const req = reqs.find((r) => r.kind === 'form');
  const doc = req && currentDocFor(req.id, bundle.docs);
  if (!req || !canEditDocs(app.status) || doc?.status === 'approved') redirect(STUDENT_APP_PATH);
  // Lo que ya sabemos, puesto; el resto lo escribe el alumno
  const saved = data?.form as Record<string, unknown> | null;
  const [first = '', ...rest] = student.name.trim().split(/\s+/);
  const initial = cleanForm(saved ?? { firstName: first, lastName: rest.join(' '), email: student.email, mobile: student.phone });
  return (
    <StudentFrame name={student.name} tabs payDue={mustPay}>
      <EnrolmentForm program={bundle.app.program} initial={{ ...initial, signature: '', accept: false }} today={today} note={doc?.status === 'rejected' ? doc.review_note : ''} />
    </StudentFrame>
  );
}
