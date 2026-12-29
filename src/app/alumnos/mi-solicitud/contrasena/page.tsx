import type { Metadata } from 'next';
import StudentFrame from '@/components/students/StudentFrame';
import StudentPassword from '@/components/students/StudentPassword';
import { cameFromFreshLink, hasStudentPassword } from '@/lib/studentPasswordServer';
import { loadStudentSpace } from '@/lib/studentSpace';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Mi contraseña · Espacio de alumno',
  robots: { index: false, follow: false },
};

export default async function ContrasenaPage() {
  const { student, space } = await loadStudentSpace();
  const [has, fresh] = await Promise.all([hasStudentPassword(student.id), cameFromFreshLink()]);
  return (
    <StudentFrame name={student.name} tabs={!!space} payDue={!!space?.mustPay}>
      <StudentPassword email={student.email} has={has} mode={fresh ? 'new' : has ? 'current' : 'link'} />
    </StudentFrame>
  );
}
