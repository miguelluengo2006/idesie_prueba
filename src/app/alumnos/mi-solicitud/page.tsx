import type { Metadata } from 'next';
import NoApplication from '@/components/students/NoApplication';
import StudentDashboard from '@/components/students/StudentDashboard';
import StudentFrame from '@/components/students/StudentFrame';
import { loadStudentSpace, studentSite } from '@/lib/studentSpace';
import { openCohorts, requirementsOf, upcomingCallOf } from '@/lib/studentsServer';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Mi candidatura · Espacio de alumno',
  robots: { index: false, follow: false },
};

export default async function MiSolicitudPage() {
  const { student, space } = await loadStudentSpace();
  if (!space) return <NoApplication name={student.name} />;
  const { app, bundle, online, plan, payment, mustPay } = space;
  const [requirements, cohorts, call] = await Promise.all([requirementsOf(app), openCohorts(app.owner_id), upcomingCallOf(app.lead_id, studentSite())]);
  return (
    <StudentFrame name={student.name} tabs bleed payDue={mustPay}>
      <StudentDashboard
        name={student.name}
        status={bundle.app.status}
        program={bundle.app.program}
        cohort={bundle.cohort}
        cohorts={online ? [] : cohorts}
        requirements={requirements}
        noDocs={app.doc_ids?.length === 0}
        docs={bundle.docs}
        submittedAt={bundle.app.submitted_at}
        decidedAt={bundle.app.decided_at}
        access={plan?.access ?? null}
        payment={payment}
        mustPay={mustPay}
        call={call}
      />
    </StudentFrame>
  );
}
