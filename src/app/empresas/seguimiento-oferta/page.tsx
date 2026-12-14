import type { Metadata } from 'next';
import { SubPageShell } from '@/components/home/SubPage';
import CompanyOfferTracking from '@/components/jobs/CompanyOfferTracking';

export const metadata: Metadata = {
  title: 'Seguimiento de tu oferta · Recluta Talento IDESIE',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default function SeguimientoOfertaPage() {
  return (
    <SubPageShell>
      <section className="field-tint px-4 md:px-6 pt-28 md:pt-40 pb-20 md:pb-28 min-h-[70svh]">
        <div className="max-w-3xl mx-auto">
          <p className="text-xs font-semibold tracking-[0.28em] uppercase text-[var(--signal)]">Recluta Talento IDESIE</p>
          <CompanyOfferTracking />
        </div>
      </section>
    </SubPageShell>
  );
}
