import type { Metadata } from 'next';
import NoApplication from '@/components/students/NoApplication';
import StudentFrame from '@/components/students/StudentFrame';
import StudentPayments from '@/components/students/StudentPayments';
import { loadStudentSpace } from '@/lib/studentSpace';
import { loadTransferDetails } from '@/lib/studentsServer';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Mis pagos · Espacio de alumno',
  robots: { index: false, follow: false },
};

export default async function PagosPage() {
  const { student, space } = await loadStudentSpace();
  if (!space) return <NoApplication name={student.name} />;
  const { app, bundle, online, today, plan, mustPay } = space;
  return (
    <StudentFrame name={student.name} tabs payDue={mustPay}>
      <StudentPayments program={bundle.app.program} accepted={bundle.app.status === 'accepted'} online={online} payments={bundle.payments} plan={plan} transferDetails={await loadTransferDetails(app.owner_id)} today={today} />
    </StudentFrame>
  );
}
