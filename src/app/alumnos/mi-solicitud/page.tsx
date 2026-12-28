import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import StudentFrame from '@/components/students/StudentFrame';
import StudentDashboard from '@/components/students/StudentDashboard';
import { SITE_URL } from '@/lib/seo';
import { formatDay, madridDay, installmentName, nextInstallment, planTotals } from '@/lib/installments';
import { installmentPayUrl, planByEmail, planUrl } from '@/lib/installmentsServer';
import { STUDENT_PATH, modalityOf } from '@/lib/students';
import type { PlanInfo } from '@/components/students/StudentExtras';
import { currentStudent, latestApplicationOf, loadBundle, requirementsOf, loadTransferDetails, openCohorts, upcomingCallOf } from '@/lib/studentsServer';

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
  const site = process.env.NEXT_PUBLIC_SITE_URL || SITE_URL;
  const [bundle, requirements, transferDetails, cohorts, plan, call] = await Promise.all([loadBundle(app.id), requirementsOf(app), loadTransferDetails(app.owner_id), openCohorts(app.owner_id), planByEmail(app.owner_id, student.email), upcomingCallOf(app.lead_id, site)]);
  if (!bundle) redirect(STUDENT_PATH);
  const online = modalityOf(bundle.app.program) === 'online';
  const today = madridDay();
  let planInfo: PlanInfo | null = null;
  // El plan de cuotas es del online: en el presencial los pagos los abre admisiones en la propia solicitud
  if (plan && online) {
    const n = nextInstallment(plan.installments);
    const t = planTotals(plan.installments);
    planInfo = {
      url: planUrl(site, plan.token), status: plan.status, access: plan.access, ...t,
      next: n ? { name: installmentName(n.position, plan.installments), position: n.position, amountCents: n.amountCents, due: formatDay(n.dueDate), state: n.status === 'claimed' ? 'review' : n.dueDate < today ? 'late' : 'next', payUrl: installmentPayUrl(plan, n, site) } : null,
    };
  }
  return (
    <StudentFrame name={student.name}>
      <StudentDashboard
        name={student.name}
        status={bundle.app.status}
        program={bundle.app.program}
        cohort={bundle.cohort}
        cohorts={online ? [] : cohorts}
        requirements={requirements}
        noDocs={app.doc_ids?.length === 0}
        online={online}
        plan={planInfo}
        call={call}
        docs={bundle.docs}
        payments={bundle.payments}
        transferDetails={transferDetails}
        today={today}
      />
    </StudentFrame>
  );
}
