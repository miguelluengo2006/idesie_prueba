import type { Metadata } from 'next';
import IdesieLogo from '@/components/home/IdesieLogo';
import RedeemLink from '@/components/jobs/RedeemLink';

export const metadata: Metadata = {
  title: 'Entrando en la bolsa de empleo',
  robots: { index: false, follow: false },
  // El enlace del email no debe filtrarse a otras webs
  referrer: 'no-referrer',
};

export default function EntrarPage() {
  return (
    <div className="home-root field-navy min-h-svh flex flex-col items-center justify-center gap-10 px-6 text-center">
      <IdesieLogo tone="white" className="h-11" priority />
      <RedeemLink />
    </div>
  );
}
