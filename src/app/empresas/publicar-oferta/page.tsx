import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { SubPageShell } from '@/components/home/SubPage';
import CompanyOfferForm from '@/components/jobs/CompanyOfferForm';
import { CONTACT } from '@/lib/bim';
import { JOB_BOARD_PATH } from '@/lib/jobBoard';
import { OG_IMAGES } from '@/lib/seo';

const TITLE = 'Publica una oferta de empleo BIM · Recluta Talento IDESIE';
const DESCRIPTION =
  'Encuentra talento BIM formado en IDESIE. Envía tu oferta: la revisamos, la publicamos en la bolsa de empleo de alumnos y alumni y te llegan las candidaturas por email.';

export const metadata: Metadata = {
  alternates: { canonical: '/empresas/publicar-oferta' },
  title: TITLE,
  description: DESCRIPTION,
  openGraph: { title: TITLE, description: DESCRIPTION, type: 'website', siteName: CONTACT.name, locale: 'es_ES', images: OG_IMAGES },
};

const STEPS = ['Envías la oferta con este formulario', 'IDESIE la revisa y la publica', 'Recibes las candidaturas por email'];

export default function PublicarOfertaPage() {
  return (
    <SubPageShell>
      <section className="field-navy px-4 md:px-6 pt-28 md:pt-40 pb-20 md:pb-24">
        <div className="max-w-6xl mx-auto flex flex-col lg:flex-row lg:items-end justify-between gap-10">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-[0.28em] uppercase text-[var(--signal)]">Recluta Talento IDESIE</p>
            <h1 className="font-kinetic font-bold text-4xl md:text-6xl leading-[1.06] mt-4 text-balance">Encuentra talento BIM formado en IDESIE</h1>
            <p className="text-lg text-[#c9d9f0] leading-relaxed mt-5">
              Envíanos tu oferta. Nuestro equipo la revisa, la publica en la bolsa de empleo y te hace llegar las candidaturas de alumnos y alumni.
            </p>
            <Link href={JOB_BOARD_PATH} className="inline-flex items-center gap-1.5 text-sm text-[#c9d9f0] hover:text-[#fff] mt-6">
              ¿Eres alumno? Accede a la bolsa de empleo <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>
          <ol className="space-y-3.5">
            {STEPS.map((s, i) => (
              <li key={s} className="flex items-center gap-3.5 text-[#e8eef9]">
                <span className="w-8 h-8 shrink-0 rounded-full bg-[#ffba08] text-[#0a1f44] font-bold grid place-items-center" aria-hidden="true">
                  {i + 1}
                </span>
                {s}
              </li>
            ))}
          </ol>
        </div>
      </section>
      <section className="field-tint px-4 md:px-6 pb-20 md:pb-28">
        <div className="max-w-6xl mx-auto -mt-8">
          <CompanyOfferForm />
        </div>
      </section>
    </SubPageShell>
  );
}
