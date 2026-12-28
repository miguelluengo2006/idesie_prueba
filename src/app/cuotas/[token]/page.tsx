import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { SubPageShell } from '@/components/home/SubPage';
import PlanView, { type PlanViewData } from '@/components/installments/PlanView';
import { SITE_URL } from '@/lib/seo';
import { formatDay, installmentName, isPlanToken, madridDay, nextInstallment, planTotals } from '@/lib/installments';
import { installmentPayUrl, planByToken } from '@/lib/installmentsServer';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Tus cuotas', robots: { index: false, follow: false }, referrer: 'no-referrer' };

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const plan = isPlanToken(token) ? await planByToken(token) : null;
  if (!plan) notFound();
  const today = madridDay();
  const live = plan.installments.filter((i) => i.status !== 'cancelled');
  const next = nextInstallment(live);
  const site = process.env.NEXT_PUBLIC_SITE_URL || SITE_URL;
  const totals = planTotals(live);
  const pendingState = (i: (typeof live)[number]) => (i.status === 'claimed' ? 'review' : i.dueDate < today ? 'late' : 'next') as 'review' | 'late' | 'next';
  const data: PlanViewData = {
    token, firstName: plan.firstName, program: plan.program, status: plan.status, access: plan.access,
    totalCents: totals.totalCents, paidCents: totals.paidCents,
    rows: live.map((i) => ({
      position: i.position, name: installmentName(i.position, live), amountCents: i.amountCents, due: formatDay(i.dueDate),
      state: i.status === 'paid' ? 'paid' : i.id === next?.id || i.status === 'claimed' || i.dueDate < today ? pendingState(i) : 'later',
    })),
    next: next ? { position: next.position, name: installmentName(next.position, live), amountCents: next.amountCents, due: formatDay(next.dueDate), state: pendingState(next), payUrl: installmentPayUrl(plan, next, site), canClaim: !next.claimedAt } : null,
  };
  return (
    <SubPageShell>
      <section className="field-tint px-4 md:px-6 pt-32 md:pt-40 pb-20 md:pb-28 min-h-[80svh] text-[#0a1f44]">
        <PlanView plan={data} />
      </section>
    </SubPageShell>
  );
}
