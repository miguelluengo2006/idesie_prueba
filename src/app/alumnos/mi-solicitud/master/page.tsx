import type { Metadata } from 'next';
import NoApplication from '@/components/students/NoApplication';
import StudentFrame from '@/components/students/StudentFrame';
import StudentMasterView from '@/components/students/StudentMasterView';
import { dateLabel } from '@/lib/studentDates';
import { studentMaster } from '@/lib/studentMaster';
import { loadStudentSpace } from '@/lib/studentSpace';
import { programIdOf } from '@/lib/students';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Mi máster · Espacio de alumno',
  robots: { index: false, follow: false },
};

export default async function MiMasterPage() {
  const { student, space } = await loadStudentSpace();
  if (!space) return <NoApplication name={student.name} />;
  return (
    <StudentFrame name={student.name} tabs bleed payDue={space.mustPay}>
      <StudentMasterView master={studentMaster(programIdOf(space.bundle.app.program))} startsAt={space.bundle.cohort ? dateLabel(space.bundle.cohort.starts_at) : null} />
    </StudentFrame>
  );
}
