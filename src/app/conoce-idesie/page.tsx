import Link from 'next/link';
import { ArrowUpRight, Compass, FileText, Leaf, Sparkles, Users } from 'lucide-react';
import Reveal, { SectionHead } from '@/components/home/Reveal';
import { CtaBand, PageHero, SubPageShell } from '@/components/home/SubPage';
import { CONOCE_EYEBROW, ConoceNav } from '@/components/home/Conoce';
import { CONOCE_BASE, CONOCE_SECTIONS, conoceMetadata } from '@/lib/conoce';
import { CONTACT } from '@/lib/bim';
import { FACTS } from '@/lib/content';

export const metadata = conoceMetadata(
  CONOCE_BASE,
  'Conoce IDESIE',
  'IDESIE Business & Tech School: escuela de negocios del ámbito tecnológico, especializada en BIM y transformación digital del sector AEC. Misión, transparencia, IA, diversidad y sostenibilidad.',
);

const ICONS: Record<string, React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>> = {
  'mision-vision-valores': Compass,
  transparencia: FileText,
  ia: Sparkles,
  diversidad: Users,
  sostenibilidad: Leaf,
};

const STATS = [
  { value: '2011', label: 'año de constitución de la escuela' },
  { value: FACTS.students, label: 'alumnos formados' },
  { value: FACTS.companies, label: 'empresas colaboradoras' },
  { value: FACTS.placement, label: 'inserción laboral' },
];

export default function ConocePage() {
  return (
    <SubPageShell>
      <PageHero
        eyebrow={CONOCE_EYEBROW}
        title="Conoce IDESIE"
        lead="Somos una escuela de negocios del ámbito tecnológico. Desde Madrid formamos a ingenieros y arquitectos para dirigir la transformación digital del sector de la construcción."
      />
      <ConoceNav />

      <section aria-label="IDESIE en cifras" className="field-white px-4 md:px-6 py-10 md:py-12">
        <dl className="max-w-6xl mx-auto grid grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-8">
          {STATS.map((s, i) => (
            <Reveal key={s.label} delay={i * 0.08}>
              <dt className="sr-only">{s.label}</dt>
              <dd>
                <p className="font-kinetic font-black text-3xl md:text-4xl">{s.value}</p>
                <p className="text-sm text-white/60 mt-1.5 max-w-[16rem]">{s.label}</p>
              </dd>
            </Reveal>
          ))}
        </dl>
      </section>

      <section aria-labelledby="quienes-title" className="field-tint px-4 md:px-6 py-16 md:py-24">
        <div className="max-w-6xl mx-auto grid lg:grid-cols-[1fr_1.1fr] gap-10 lg:gap-16 items-start">
          <SectionHead
            eyebrow="Quiénes somos"
            title={<span id="quienes-title">Negocio y tecnología, en la misma aula</span>}
          />
          <Reveal className="space-y-5 text-white/70 leading-relaxed md:text-lg">
            <p>
              IDESIE Business &amp; Tech School nació en Madrid en 2011 para formar a los profesionales que el sector AEC (arquitectura,
              ingeniería y construcción) necesitaba ante la llegada del BIM. Fuimos de los primeros en España en ofrecer un máster en esta
              metodología.
            </p>
            <p>
              Hoy combinamos la visión de una escuela de negocios (dirección de proyectos, gestión de equipos, relación con el cliente) con la
              especialización técnica: modelado, coordinación, automatización e inteligencia artificial aplicadas al ciclo de vida del
              edificio y la infraestructura.
            </p>
            <p>
              Lo hacemos con un método propio, <strong>Learning by Working</strong>: proyectos reales de empresas, tutores en activo y
              competencias certificadas por entidades independientes.
            </p>
          </Reveal>
        </div>
      </section>

      <section aria-labelledby="apartados-title" className="field-white px-4 md:px-6 py-16 md:py-24">
        <div className="max-w-6xl mx-auto">
          <SectionHead eyebrow="Explora" title={<span id="apartados-title">Lo que nos define</span>} />
          <ul className="mt-12 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {CONOCE_SECTIONS.map((s, i) => {
              const Icon = ICONS[s.slug] ?? Compass;
              return (
                <li key={s.slug} className="h-full">
                  <Reveal delay={i * 0.06} className="h-full">
                    <Link
                      href={s.href}
                      className="group h-full ui-card p-6 md:p-7 flex flex-col transition-transform hover:-translate-y-0.5"
                    >
                      <span className="w-11 h-11 rounded-xl bg-[var(--signal)]/10 text-[var(--signal)] grid place-items-center">
                        <Icon className="w-5 h-5" aria-hidden={true} />
                      </span>
                      <h3 className="font-kinetic font-bold text-lg mt-5">{s.title}</h3>
                      <p className="text-sm text-white/60 leading-relaxed mt-2 flex-1">{s.text}</p>
                      <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--signal)]">
                        Saber más
                        <ArrowUpRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
                      </span>
                    </Link>
                  </Reveal>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <CtaBand
        title="¿Quieres conocernos en persona?"
        text={`Ven a vernos a ${CONTACT.address} o agenda una llamada y te contamos cómo trabajamos.`}
        pack="Conoce IDESIE"
      />
    </SubPageShell>
  );
}
