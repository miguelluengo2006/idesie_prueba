import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, ArrowUpRight } from 'lucide-react';
import ActiveTabIntoView from '@/components/conoce/ActiveTabIntoView';
import { CtaBand, SubPageShell } from '@/components/home/SubPage';
import { CONTACT } from '@/lib/bim';
import { CONOCE_SECTIONS } from '@/lib/conoce';
import { OG_IMAGES } from '@/lib/seo';

/** Metadatos comunes de las páginas de Conoce IDESIE. */
export function conoceMetadata(path: string, title: string, description: string): Metadata {
  return {
    alternates: { canonical: path },
    title,
    description,
    openGraph: { title, description, type: 'website', siteName: CONTACT.name, locale: 'es_ES', images: OG_IMAGES },
    twitter: { card: 'summary_large_image', images: ['/og-idesie.png'], title, description },
  };
}

/** Pestañas para saltar entre apartados. En móvil se desplazan en horizontal. */
function ConoceTabs({ current }: { current: string }) {
  return (
    <nav aria-label="Apartados de Conoce IDESIE" className="field-white border-y border-[#0a1f44]/10 sticky top-16 md:top-20 z-30">
      <ul id="conoce-tabs" className="relative max-w-6xl mx-auto px-4 md:px-6 flex gap-1.5 overflow-x-auto py-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {CONOCE_SECTIONS.map((s) => {
          const active = s.href === current;
          return (
            <li key={s.href} className="shrink-0">
              <Link
                href={s.href}
                aria-current={active ? 'page' : undefined}
                className={`inline-flex items-center rounded-full px-4 min-h-10 text-sm font-medium whitespace-nowrap transition-colors ${
                  active ? 'bg-[#0a1f44] text-[#fff]' : 'text-[#0d1522]/70 hover:bg-[#e9f0fc] hover:text-[#0a1f44]'
                }`}
              >
                {s.short}
              </Link>
            </li>
          );
        })}
      </ul>
      <ActiveTabIntoView listId="conoce-tabs" />
    </nav>
  );
}

/**
 * Armazón de cada apartado: cabecera con migas, pestañas, contenido y cierre con llamada a la acción.
 * `heroExtra` va dentro de la cabecera (p. ej. las tres ideas clave de IA o sostenibilidad).
 */
export default function ConoceShell({
  current,
  title,
  lead,
  heroExtra,
  cta,
  children,
}: {
  current: string;
  title: React.ReactNode;
  lead: React.ReactNode;
  heroExtra?: React.ReactNode;
  cta: { title: string; text: string; href?: string; label?: string };
  children: React.ReactNode;
}) {
  const isHub = current === '/conoce-idesie';
  return (
    <SubPageShell>
      <section className="field-tint px-4 md:px-6 pt-28 pb-14 md:pt-36 md:pb-20">
        <div className="max-w-6xl mx-auto">
          <Link
            href={isHub ? '/' : '/conoce-idesie'}
            className="inline-flex items-center gap-2 text-sm text-white/60 hover:text-[#0a1f44] transition-colors mb-8"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" /> {isHub ? 'Inicio' : 'Conoce IDESIE'}
          </Link>
          <p className="text-xs font-semibold tracking-[0.2em] uppercase text-[var(--signal)]">Escuela de negocios · Ámbito tecnológico</p>
          <h1 className="font-kinetic font-bold text-[2rem] sm:text-4xl md:text-6xl leading-[1.1] mt-4 max-w-4xl text-balance">{title}</h1>
          <div className="text-lg md:text-xl text-white/60 max-w-2xl leading-relaxed mt-6">{lead}</div>
          {heroExtra}
        </div>
      </section>

      <ConoceTabs current={current} />

      {children}

      {cta.href ? (
        <section className="field-navy px-4 md:px-6 py-16 md:py-24">
          <div className="max-w-6xl mx-auto flex flex-col lg:flex-row gap-8 lg:items-center justify-between">
            <div className="max-w-2xl">
              <h2 className="font-kinetic font-bold text-2xl md:text-4xl leading-[1.15]">{cta.title}</h2>
              <p className="text-[#c9d9f0] mt-4 leading-relaxed">{cta.text}</p>
            </div>
            <Link href={cta.href} className="btn btn-cta shrink-0">
              {cta.label}
              <span className="btn-dot">
                <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
              </span>
            </Link>
          </div>
        </section>
      ) : (
        <CtaBand title={cta.title} text={cta.text} label={cta.label} />
      )}
    </SubPageShell>
  );
}

/** Tres ideas numeradas bajo el titular (IA y Sostenibilidad). */
export function HeroTriad({ items }: { items: { title: string; text: string }[] }) {
  return (
    <ol className="grid sm:grid-cols-3 gap-4 mt-12">
      {items.map((it, i) => (
        <li key={it.title} className="ui-card p-6">
          <span className="font-kinetic font-bold text-2xl text-[var(--signal)] tabular-nums">{String(i + 1).padStart(2, '0')}</span>
          <h2 className="font-kinetic font-bold text-lg mt-3">{it.title}</h2>
          <p className="text-sm text-white/60 leading-relaxed mt-2">{it.text}</p>
        </li>
      ))}
    </ol>
  );
}
