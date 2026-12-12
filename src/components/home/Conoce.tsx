import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import Reveal from '@/components/home/Reveal';
import { CONOCE_BASE, CONOCE_SECTIONS } from '@/lib/conoce';

/** Etiqueta de marca de toda la sección: IDESIE como escuela de negocios del ámbito tecnológico. */
export const CONOCE_EYEBROW = 'Escuela de negocios · Ámbito tecnológico';

/** Cabecera de los apartados de «Conoce IDESIE»: vuelve a la página principal de la sección, no a la home. */
export function ConoceHero({
  eyebrow,
  title,
  lead,
  children,
}: {
  eyebrow: string;
  title: React.ReactNode;
  lead: string;
  children?: React.ReactNode;
}) {
  return (
    <section className="field-tint px-4 md:px-6 pt-28 pb-14 md:pt-36 md:pb-16">
      <div className="max-w-6xl mx-auto">
        <Link
          href={CONOCE_BASE}
          className="inline-flex items-center gap-2 text-sm text-white/60 hover:text-[#0a1f44] transition-colors mb-8"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" /> Conoce IDESIE
        </Link>
        <p className="text-xs font-semibold tracking-[0.2em] uppercase text-[var(--signal)]">{eyebrow}</p>
        <h1 className="font-kinetic font-bold text-3xl sm:text-4xl md:text-6xl leading-[1.12] mt-4 max-w-4xl">{title}</h1>
        <p className="text-lg md:text-xl text-white/60 max-w-2xl leading-relaxed mt-6">{lead}</p>
        {children}
      </div>
    </section>
  );
}

/** Barra para saltar entre los apartados de la sección, con el actual marcado. */
export function ConoceNav({ current }: { current?: string }) {
  return (
    <nav aria-label="Apartados de Conoce IDESIE" className="field-white border-y border-[#0a1f44]/10 px-4 md:px-6">
      <ul className="max-w-6xl mx-auto flex gap-1 overflow-x-auto py-3 -mx-1">
        <li>
          <Link
            href={CONOCE_BASE}
            aria-current={current === undefined ? 'page' : undefined}
            className={pillClass(current === undefined)}
          >
            Conoce IDESIE
          </Link>
        </li>
        {CONOCE_SECTIONS.map((s) => (
          <li key={s.slug}>
            <Link href={s.href} aria-current={current === s.slug ? 'page' : undefined} className={pillClass(current === s.slug)}>
              {s.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function pillClass(active: boolean) {
  return `block whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium transition-colors ${
    active ? 'bg-[#0a1f44] text-[#ffffff]' : 'text-[#0a1f44]/70 hover:bg-[#0a1f44]/5 hover:text-[#0a1f44]'
  }`;
}

/** Tres pilares numerados bajo la cabecera, como los bloques de portada de la sección. */
export function Pillars({ items }: { items: { title: string; text: string }[] }) {
  return (
    <div className="mt-12 grid sm:grid-cols-3 gap-4">
      {items.map((p, i) => (
        <Reveal key={p.title} delay={i * 0.08} className="h-full">
          <div className="h-full ui-card p-6">
            <span className="font-kinetic font-black text-2xl text-[var(--signal)]">{String(i + 1).padStart(2, '0')}</span>
            <h2 className="font-kinetic font-bold text-lg mt-2">{p.title}</h2>
            <p className="text-sm text-white/60 leading-relaxed mt-2">{p.text}</p>
          </div>
        </Reveal>
      ))}
    </div>
  );
}
