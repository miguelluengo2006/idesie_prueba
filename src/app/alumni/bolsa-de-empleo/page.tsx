import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import IdesieLogo from '@/components/home/IdesieLogo';
import JobBoardLogin from '@/components/home/JobBoardLogin';
import { redirect } from 'next/navigation';
import { CONTACT } from '@/lib/bim';
import { OFFERS_PATH } from '@/lib/jobBoard';
import { currentMember } from '@/lib/jobBoardServer';

export const metadata: Metadata = {
  alternates: { canonical: '/alumni/bolsa-de-empleo' },
  title: 'Bolsa de empleo · Acceso para alumnos y alumni',
  description: 'Ofertas de empresas del sector, revisadas por IDESIE y reservadas para alumnos y alumni.',
  // Es la puerta de una zona privada: no aporta nada en Google
  robots: { index: false, follow: true },
};

const OFFER_HREF = `mailto:${CONTACT.email}?subject=${encodeURIComponent('Oferta de empleo para la bolsa de IDESIE')}`;

/** Acceso a la bolsa de empleo: mensaje de marca a la izquierda y formulario de entrada a la derecha. */
export default async function BolsaDeEmpleoPage() {
  // Con sesión abierta no hace falta volver a entrar
  if (await currentMember()) redirect(OFFERS_PATH);
  return (
    <div className="home-root min-h-svh flex flex-col lg:flex-row bg-[#e9f0fc]">
      <section className="field-navy lg:w-1/2 px-6 sm:px-12 lg:px-16 py-10 lg:py-14 flex flex-col justify-between gap-12">
        <div className="flex items-center justify-between gap-4">
          <Link href="/" aria-label={`${CONTACT.name} · inicio`}>
            <IdesieLogo tone="white" className="h-10" priority />
          </Link>
          <Link href="/alumni" className="inline-flex items-center gap-2 text-sm text-[#c9d9f0] hover:text-[#fff] transition-colors">
            <ArrowLeft className="w-4 h-4" aria-hidden="true" /> Alumni
          </Link>
        </div>
        <div>
          <p className="text-xs font-semibold tracking-[0.28em] uppercase text-[var(--signal)]">Bolsa de empleo</p>
          <h1 className="font-kinetic font-bold text-4xl sm:text-5xl lg:text-6xl leading-[1.05] mt-5 max-w-xl text-balance">
            Tu próximo proyecto empieza aquí.
          </h1>
          <p className="text-lg text-[#c9d9f0] leading-relaxed mt-5 max-w-md">
            Ofertas de empresas del sector, revisadas por IDESIE y reservadas para alumnos y alumni.
          </p>
        </div>
        <dl className="flex flex-col-reverse w-fit">
          <dt className="text-sm text-[#c9d9f0] mt-1">países con alumni IDESIE</dt>
          <dd className="font-kinetic font-bold text-3xl">24</dd>
        </dl>
      </section>

      <section className="lg:w-1/2 flex items-center justify-center px-6 py-12 lg:py-14">
        <div className="w-full max-w-md">
          <h2 className="font-kinetic font-bold text-3xl text-[#0a1f44]">Accede a la bolsa de empleo</h2>
          <p className="text-[#0d1522]/70 mt-2">Sin contraseñas: escribe tu email y te enviamos un enlace para entrar.</p>
          <JobBoardLogin />
          <div className="border-t border-[#0a1f44]/12 mt-8 pt-6">
            <p className="font-semibold text-[#0a1f44]">¿Eres una empresa?</p>
            <p className="text-sm text-[#0d1522]/70 mt-1.5">
              Envíanos tu oferta sin necesidad de cuenta. La revisamos y la compartimos con nuestros alumnos.
            </p>
            <a href={OFFER_HREF} className="inline-flex items-center gap-1.5 mt-3 font-semibold text-[#0052cc] hover:gap-2.5 transition-all">
              Enviar una oferta de empleo <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
