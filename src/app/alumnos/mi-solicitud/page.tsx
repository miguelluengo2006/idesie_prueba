import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import StudentFrame from '@/components/students/StudentFrame';
import StudentDashboard from '@/components/students/StudentDashboard';
import { STUDENT_PATH } from '@/lib/students';
import { currentStudent, latestApplicationOf, loadBundle, loadRequirements, loadTransferDetails, openCohorts } from '@/lib/studentsServer';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Mi solicitud · Espacio de alumno',
  robots: { index: false, follow: false },
};

export default async function MiSolicitudPage() {
  const student = await currentStudent();
  if (!student) redirect(`${STUDENT_PATH}?entrar=1`);
  const app = await latestApplicationOf(student.id);
  if (!app) {
    return (
      <StudentFrame name={student.name}>
        <h1 className="font-kinetic font-bold text-3xl text-[#0a1f44]">No tienes ninguna solicitud abierta</h1>
        <p className="text-[#0d1522]/70 mt-3">Si quieres solicitar plaza en una nueva convocatoria, escríbenos y te la abrimos.</p>
      </StudentFrame>
    );
  }
  const [bundle, requirements, transferDetails, cohorts] = await Promise.all([loadBundle(app.id), loadRequirements(app.owner_id), loadTransferDetails(app.owner_id), openCohorts(app.owner_id)]);
  if (!bundle) redirect(STUDENT_PATH);
  return (
    <StudentFrame name={student.name}>
      <StudentDashboard
        name={student.name}
        status={bundle.app.status}
        program={bundle.app.program}
        cohort={bundle.cohort}
        cohorts={cohorts}
        requirements={requirements}
        docs={bundle.docs}
        payments={bundle.payments}
        transferDetails={transferDetails}
        today={new Date().toISOString().slice(0, 10)}
      />
    </StudentFrame>
  );
}
