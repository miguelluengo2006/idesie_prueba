import Link from 'next/link';
import { Box, Building, Cloud, FileCheck2, Laptop, Recycle, Users, Zap } from 'lucide-react';
import Reveal, { SectionHead } from '@/components/home/Reveal';
import { CtaBand, SubPageShell } from '@/components/home/SubPage';
import { CONOCE_EYEBROW, ConoceHero, ConoceNav, Pillars } from '@/components/home/Conoce';
import { CONOCE_BASE, conoceMetadata } from '@/lib/conoce';

export const metadata = conoceMetadata(
  `${CONOCE_BASE}/sostenibilidad`,
  'Sostenibilidad en IDESIE',
  'Personas, planeta y propósito: cómo contribuye IDESIE, a través del BIM y la tecnología, a un sector de la construcción más sostenible.',
);

const PILLARS = [
  { title: 'Personas', text: 'Formación que genera empleo de calidad y talento para el sector.' },
  { title: 'Planeta', text: 'Tecnología para diseñar, construir y operar con menos recursos.' },
  { title: 'Propósito', text: 'Profesionales que entienden el impacto de sus decisiones.' },
];

const BIM_IMPACT = [
  {
    icon: Zap,
    title: 'Diseño eficiente',
    text: 'Los modelos permiten analizar energía, materiales y alternativas de diseño antes de construir.',
  },
  {
    icon: Recycle,
    title: 'Menos errores y residuos',
    text: 'Coordinar disciplinas sobre un modelo común detecta conflictos en la oficina, no en la obra.',
  },
  {
    icon: Building,
    title: 'Ciclo de vida completo',
    text: 'Formamos en operación y mantenimiento: el edificio se gestiona con datos durante toda su vida útil.',
  },
  {
    icon: FileCheck2,
    title: 'Información fiable',
    text: 'La gestión de la información según la ISO 19650 hace que las decisiones se tomen con datos trazables.',
  },
];

const ACTION = [
  {
    title: 'Docencia',
    text: 'La sostenibilidad está presente en los programas como criterio de proyecto: eficiencia, ciclo de vida y calidad de la información.',
    href: '/masters',
    cta: 'Ver programas',
  },
  {
    title: 'Empresas',
    text: 'Con la consultoría BIM y la formación in-company ayudamos a las empresas a digitalizar sus procesos y a trabajar con más eficiencia.',
    href: '/empresas',
    cta: 'Soluciones para empresas',
  },
  {
    title: 'Comunidad',
    text: 'Conectamos a alumnos, profesores y empresas para compartir buenas prácticas en un sector que necesita transformarse.',
    href: '/profesores',
    cta: 'Conoce al claustro',
  },
];

const SCHOOL = [
  { icon: Laptop, title: 'Formación online y blended', text: 'Menos desplazamientos gracias a los formatos online y al 50 % online del máster blended.' },
  { icon: Cloud, title: 'Campus virtual', text: 'Materiales, entregas y tutorías en formato digital.' },
  { icon: Users, title: 'Empleo de calidad', text: 'Prácticas en empresa y seguimiento de la inserción laboral de cada promoción.' },
  { icon: Box, title: 'Buen gobierno', text: 'Información pública sobre la entidad, sus resultados y sus responsables.' },
];

const SDG = [
  { n: 4, title: 'Educación de calidad' },
  { n: 8, title: 'Trabajo decente y crecimiento económico' },
  { n: 9, title: 'Industria, innovación e infraestructura' },
  { n: 11, title: 'Ciudades y comunidades sostenibles' },
  { n: 13, title: 'Acción por el clima' },
];

export default function SostenibilidadPage() {
  return (
    <SubPageShell>
      <ConoceHero
        eyebrow={CONOCE_EYEBROW}
        title={
          <>
            Sostenibilidad en IDESIE: <span className="text-[var(--signal)]">construir mejor</span> empieza por formar mejor
          </>
        }
        lead="La sostenibilidad va desde el impacto de un edificio en su entorno hasta cómo se trata a las personas que lo diseñan y lo construyen. Como escuela del ámbito tecnológico, nuestra forma de contribuir es formar a quien toma esas decisiones."
      >
        <Pillars items={PILLARS} />
      </ConoceHero>
      <ConoceNav current="sostenibilidad" />

      <section aria-labelledby="bim-title" className="field-white px-4 md:px-6 py-16 md:py-24">
        <div className="max-w-6xl mx-auto">
          <SectionHead
            eyebrow="Tecnología con impacto"
            title={<span id="bim-title">El BIM, una herramienta para la sostenibilidad</span>}
            lead="La digitalización no es un fin en sí misma: es la manera más eficaz de reducir errores, recursos y residuos en la construcción."
          />
          <ul className="mt-12 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {BIM_IMPACT.map((b, i) => (
              <li key={b.title} className="h-full">
                <Reveal delay={i * 0.06} className="h-full ui-card p-6">
                  <b.icon className="w-6 h-6 text-[var(--signal)]" aria-hidden="true" />
                  <h3 className="font-kinetic font-bold text-base mt-4">{b.title}</h3>
                  <p className="text-sm text-white/60 leading-relaxed mt-2">{b.text}</p>
                </Reveal>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-labelledby="accion-title" className="field-tint px-4 md:px-6 py-16 md:py-24">
        <div className="max-w-6xl mx-auto">
          <SectionHead eyebrow="Ámbitos de acción" title={<span id="accion-title">Ideas que llegan a la obra</span>} />
          <ul className="mt-12 grid md:grid-cols-3 gap-4">
            {ACTION.map((a, i) => (
              <li key={a.title} className="h-full">
                <Reveal delay={i * 0.08} className="h-full field-navy rounded-2xl p-7 flex flex-col">
                  <h3 className="font-kinetic font-bold text-xl text-[var(--yellow)]">{a.title}</h3>
                  <p className="text-[#c9d9f0] text-sm leading-relaxed mt-3 flex-1">{a.text}</p>
                  <Link href={a.href} className="mt-6 text-sm font-semibold underline underline-offset-4">
                    {a.cta}
                  </Link>
                </Reveal>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-labelledby="escuela-title" className="field-white px-4 md:px-6 py-16 md:py-24">
        <div className="max-w-6xl mx-auto grid lg:grid-cols-2 gap-12">
          <div>
            <SectionHead eyebrow="En casa" title={<span id="escuela-title">Una escuela que aplica lo que enseña</span>} />
            <ul className="mt-8 grid sm:grid-cols-2 gap-3">
              {SCHOOL.map((s) => (
                <li key={s.title} className="ui-card p-5">
                  <s.icon className="w-5 h-5 text-[var(--signal)]" aria-hidden="true" />
                  <h3 className="font-kinetic font-bold text-sm mt-3">{s.title}</h3>
                  <p className="text-sm text-white/60 leading-relaxed mt-1.5">
                    {s.title === 'Buen gobierno' ? (
                      <>
                        Información pública sobre la entidad, sus resultados y sus responsables en el{' '}
                        <Link href={`${CONOCE_BASE}/transparencia`} className="underline underline-offset-4">
                          portal de transparencia
                        </Link>
                        .
                      </>
                    ) : (
                      s.text
                    )}
                  </p>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <SectionHead eyebrow="Agenda 2030" title="Los Objetivos de Desarrollo Sostenible a los que contribuimos" />
            <ul className="mt-8 space-y-3">
              {SDG.map((s, i) => (
                <li key={s.n}>
                  <Reveal delay={i * 0.05} className="ui-card p-4 flex items-center gap-4">
                    <span className="w-11 h-11 rounded-lg bg-[var(--signal)] text-[#ffffff] font-kinetic font-black grid place-items-center shrink-0">
                      {s.n}
                    </span>
                    <span className="font-medium text-sm">ODS {s.n} · {s.title}</span>
                  </Reveal>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <CtaBand
        title="Forma parte de la construcción digital y sostenible"
        text="Descubre qué programa encaja contigo o cómo podemos ayudar a tu empresa."
        pack="Conoce IDESIE · Sostenibilidad"
      />
    </SubPageShell>
  );
}
