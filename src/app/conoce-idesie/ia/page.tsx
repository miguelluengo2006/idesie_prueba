import Link from 'next/link';
import { ArrowUpRight, Building2, GraduationCap, Layers, Workflow } from 'lucide-react';
import Reveal, { SectionHead } from '@/components/home/Reveal';
import { CtaBand, SubPageShell } from '@/components/home/SubPage';
import { CONOCE_EYEBROW, ConoceHero, ConoceNav, Pillars } from '@/components/home/Conoce';
import { CONOCE_BASE, conoceMetadata } from '@/lib/conoce';

export const metadata = conoceMetadata(
  `${CONOCE_BASE}/ia`,
  'IA en IDESIE',
  'Cómo integra IDESIE la inteligencia artificial en sus másteres BIM, microcredenciales y servicios a empresas: criterio profesional, transformación del flujo de trabajo e impacto en el proyecto.',
);

const PILLARS = [
  { title: 'Criterio profesional', text: 'La IA propone; el profesional revisa, contrasta y firma.' },
  { title: 'Transformación del flujo BIM', text: 'De tareas sueltas automatizadas a procesos de proyecto rediseñados.' },
  { title: 'Impacto en el proyecto', text: 'Menos horas en lo repetitivo, más tiempo para decidir mejor.' },
];

const PRINCIPLES = [
  {
    title: 'Criterio antes que herramienta',
    text: 'Las herramientas cambian cada pocos meses. Lo que perdura es saber cuándo usar la IA, cómo validar lo que produce y cuándo no fiarse de ella.',
  },
  {
    title: 'La IA cambia la gestión, no solo el modelado',
    text: 'Planificación, control de calidad, gestión de la información y comunicación con el cliente: tratamos la IA como una transformación de cómo se dirige un proyecto.',
  },
  {
    title: 'Equipos de personas y máquinas',
    text: 'Preparamos a los BIM Managers para coordinar equipos en los que conviven profesionales, automatizaciones y asistentes de IA.',
  },
  {
    title: 'Personas y responsabilidad en el centro',
    text: 'Confidencialidad, protección de datos y cumplimiento de la ISO 19650 cuando se usa IA con información de proyecto.',
  },
  {
    title: 'Formación para toda la carrera',
    text: 'Con las microcredenciales, actualizas tus competencias en IA a medida que el sector avanza, sin volver a empezar.',
  },
];

const PROGRAMS = [
  {
    icon: GraduationCap,
    title: 'Máster BIM',
    text: 'La IA aplicada al flujo BIM forma parte del bloque online del máster blended y del MBIM Online.',
    href: '/masters',
    cta: 'Ver másteres',
  },
  {
    icon: Layers,
    title: 'Microcredenciales de IA',
    text: 'Competencias concretas de IA aplicada al sector AEC, cursables sueltas o dentro de un perfil profesional.',
    href: '/ia-bim',
    cta: 'BIM con IA',
  },
  {
    icon: Building2,
    title: 'Empresas',
    text: 'Formación in-company y consultoría BIM con automatización con IA para equipos de proyecto.',
    href: '/empresas',
    cta: 'Soluciones para empresas',
  },
];

const LEARNING = [
  {
    title: 'Aprender con proyectos reales',
    text: 'Con Learning by Working, la IA se practica sobre encargos reales de empresas, no sobre ejercicios de laboratorio.',
  },
  {
    title: 'Validar, no copiar',
    text: 'Un resultado generado no es un resultado validado. Cada entregable se revisa con el tutor, que es un profesional en activo.',
  },
  {
    title: 'Simulador profesional',
    text: 'El proyecto fin de máster recrea un encargo completo, con reuniones, cambios e incidencias, en el que la IA es una herramienta más del equipo.',
  },
];

export default function IaPage() {
  return (
    <SubPageShell>
      <ConoceHero
        eyebrow={CONOCE_EYEBROW}
        title={
          <>
            IA en IDESIE: <span className="text-[var(--signal)]">liderar con criterio</span> en un sector que se automatiza
          </>
        }
        lead="La inteligencia artificial está cambiando cómo se diseñan, construyen y operan los edificios. En IDESIE no la enseñamos como una moda: es el contexto en el que nuestros alumnos van a dirigir proyectos."
      >
        <Pillars items={PILLARS} />
      </ConoceHero>
      <ConoceNav current="ia" />

      <section aria-labelledby="enfoque-title" className="field-white px-4 md:px-6 py-16 md:py-24">
        <div className="max-w-6xl mx-auto">
          <SectionHead
            eyebrow="Nuestro enfoque"
            title={<span id="enfoque-title">Cinco principios para formar en IA</span>}
            lead="Como escuela de negocios del ámbito tecnológico, nos interesa menos dominar una herramienta concreta y más formar a quien decide cómo, cuándo y para qué se usa."
          />
          <ol className="mt-12 grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {PRINCIPLES.map((p, i) => (
              <li key={p.title} className={`h-full ${i === 0 ? 'lg:col-span-1' : ''}`}>
                <Reveal delay={i * 0.06} className="h-full ui-card p-6 md:p-7">
                  <span className="font-kinetic font-black text-3xl text-[var(--signal)]">{String(i + 1).padStart(2, '0')}</span>
                  <h3 className="font-kinetic font-bold text-base leading-snug mt-3">{p.title}</h3>
                  <p className="text-sm text-white/60 leading-relaxed mt-3">{p.text}</p>
                </Reveal>
              </li>
            ))}
            <li className="h-full">
              <Reveal delay={0.3} className="h-full field-navy rounded-2xl p-6 md:p-7 flex flex-col justify-between">
                <Workflow className="w-7 h-7 text-[var(--yellow)]" aria-hidden="true" />
                <p className="font-kinetic font-bold text-xl leading-snug mt-6">
                  «La IA propone, tú decides.»
                </p>
                <p className="text-[#c9d9f0] text-sm mt-3">La idea que guía cómo trabajamos la IA en clase y en el proyecto.</p>
              </Reveal>
            </li>
          </ol>
        </div>
      </section>

      <section aria-labelledby="programas-title" className="field-tint px-4 md:px-6 py-16 md:py-24">
        <div className="max-w-6xl mx-auto">
          <SectionHead
            eyebrow="Programas"
            title={<span id="programas-title">La IA, en toda nuestra oferta</span>}
            lead="Integramos la IA en los másteres, en microcredenciales específicas y en los servicios a empresas."
          />
          <ul className="mt-12 grid md:grid-cols-3 gap-4">
            {PROGRAMS.map((p, i) => (
              <li key={p.title} className="h-full">
                <Reveal delay={i * 0.08} className="h-full">
                  <Link href={p.href} className="group h-full ui-card p-6 md:p-7 flex flex-col">
                    <p.icon className="w-6 h-6 text-[var(--signal)]" aria-hidden="true" />
                    <h3 className="font-kinetic font-bold text-lg mt-4">{p.title}</h3>
                    <p className="text-sm text-white/60 leading-relaxed mt-2 flex-1">{p.text}</p>
                    <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--signal)]">
                      {p.cta}
                      <ArrowUpRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
                    </span>
                  </Link>
                </Reveal>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-labelledby="aprender-title" className="field-white px-4 md:px-6 py-16 md:py-24">
        <div className="max-w-6xl mx-auto grid lg:grid-cols-[1fr_1.4fr] gap-10 lg:gap-16">
          <SectionHead
            eyebrow="Aprender con IA"
            title={<span id="aprender-title">Learning by Working, también con IA</span>}
          />
          <ul className="space-y-4">
            {LEARNING.map((l, i) => (
              <li key={l.title}>
                <Reveal delay={i * 0.08} className="ui-card p-6 flex gap-5">
                  <span className="font-kinetic font-black text-2xl text-[var(--signal)] shrink-0">{String(i + 1).padStart(2, '0')}</span>
                  <div>
                    <h3 className="font-kinetic font-bold text-base">{l.title}</h3>
                    <p className="text-sm text-white/60 leading-relaxed mt-2">{l.text}</p>
                  </div>
                </Reveal>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-labelledby="carrera-title" className="field-tint px-4 md:px-6 py-16 md:py-24">
        <div className="max-w-4xl mx-auto text-center">
          <Reveal>
            <span className="text-xs font-semibold tracking-[0.2em] uppercase text-[var(--signal)]">Desarrollo profesional</span>
            <h2 id="carrera-title" className="font-kinetic font-bold text-3xl md:text-5xl leading-[1.15] mt-4">
              La tecnología cambia. El liderazgo sigue siendo humano.
            </h2>
            <p className="text-white/60 mt-6 text-base md:text-lg leading-relaxed">
              Las empresas colaboradoras nos cuentan qué perfiles necesitan, y ajustamos los contenidos de IA a lo que se pide en los
              equipos de proyecto. Así, nuestros alumnos llegan al mercado sabiendo usar la IA y sabiendo dirigir a quien la usa.
            </p>
          </Reveal>
        </div>
      </section>

      <CtaBand
        title="¿Quieres incorporar la IA a tu forma de trabajar?"
        text="Te ayudamos a elegir entre el máster, las microcredenciales de IA o un itinerario para tu equipo."
        pack="Conoce IDESIE · IA"
      />
    </SubPageShell>
  );
}
