import { redirect } from 'next/navigation';
import type { PlanInfo } from '@/components/students/StudentExtras';
import { formatDay, installmentName, madridDay, nextInstallment, planTotals } from '@/lib/installments';
import { installmentPayUrl, planByEmail, planUrl } from '@/lib/installmentsServer';
import { SITE_URL } from '@/lib/seo';
import { STUDENT_PATH, modalityOf, paymentsSummary } from '@/lib/students';
import { currentStudent, latestApplicationOf, loadBundle } from '@/lib/studentsServer';

export const studentSite = () => process.env.NEXT_PUBLIC_SITE_URL || SITE_URL;

/** Lo que comparten los apartados del espacio del alumno. Sin sesión, a la entrada; `space` es null si no tiene solicitud. */
export async function loadStudentSpace() {
  const student = await currentStudent();
  if (!student) redirect(`${STUDENT_PATH}?entrar=1`);
  const app = await latestApplicationOf(student.id);
  if (!app) return { student, space: null };
  const site = studentSite();
  const [bundle, found] = await Promise.all([loadBundle(app.id), planByEmail(app.owner_id, student.email)]);
  if (!bundle) redirect(STUDENT_PATH);
  const online = modalityOf(bundle.app.program) === 'online';
  const today = madridDay();
  let plan: PlanInfo | null = null;
  // El plan de cuotas es del online: en el presencial los pagos los abre admisiones en la propia solicitud
  if (found && online) {
    const n = nextInstallment(found.installments);
    plan = {
      url: planUrl(site, found.token), status: found.status, access: found.access, ...planTotals(found.installments),
      next: n ? { name: installmentName(n.position, found.installments), position: n.position, amountCents: n.amountCents, due: formatDay(n.dueDate), state: n.status === 'claimed' ? 'review' : n.dueDate < today ? 'late' : 'next', payUrl: installmentPayUrl(found, n, site) } : null,
    };
  }
  const pay = paymentsSummary(bundle.payments, today);
  const payment: 'pending' | 'done' | 'none' = pay.next || plan?.next ? 'pending' : pay.totalCents > 0 || plan ? 'done' : 'none';
  // Con el curso ya abierto, la cuota siguiente no es urgente: solo se destaca si se ha pasado la fecha
  const mustPay = plan?.next ? plan.next.state === 'late' || (plan.next.state === 'next' && plan.access !== 'open') : pay.next?.status === 'pending';
  return { student, space: { app, bundle, online, today, plan, payment, mustPay } };
}
