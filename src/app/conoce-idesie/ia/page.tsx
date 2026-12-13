import Link from 'next/link';
import { ArrowUpRight, Building2, GraduationCap, Layers, Quote } from 'lucide-react';
import ConoceShell, { HeroTriad, conoceMetadata } from '@/components/conoce/ConoceShell';
import Reveal, { SectionHead } from '@/components/home/Reveal';
import Section from '@/components/home/Section';

const PATH = '/conoce-idesie/ia';

export const metadata = conoceMetadata(
  PATH,
  'IA en IDESIE: liderar con criterio en un sector que se automatiza',
  'Cómo integra IDESIE la inteligencia artificial en sus másteres, microcredenciales y servicios a empresas: criterio profesional, flujo BIM y responsabilidad.',
);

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

const OFFER = [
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

const LEARN = [
  { title: 'Aprender con proyectos reales', text: 'Con Learning by Working, la IA se practica sobre encargos reales de empresas, no sobre ejercicios de laboratorio.' },
  { title: 'Validar, no copiar', text: 'Un resultado generado no es un resultado validado. Cada entregable se revisa con el tutor, que es un profesional en activo.' },
  {
    title: 'Simulador profesional',
    text: 'El proyecto fin de máster recrea un encargo completo, con reuniones, cambios e incidencias, en el que la IA es una herramienta más del equipo.',
  },
];

export default function IaPage() {
  return (
    <ConoceShell
      current={PATH}
      title={
        <>
          IA en IDESIE: <span className="text-[#0063e6]">liderar con criterio</span> en un sector que se automatiza
        </>
      }
      lead="La inteligencia artificial está cambiando cómo se diseñan, construyen y operan los edificios. En IDESIE no la enseñamos como una moda: es el contexto en el que nuestros alumnos van a dirigir proyectos."
      heroExtra={
        <HeroTriad
          items={[
            { title: 'Criterio profesional', text: 'La IA propone; el profesional revisa, contrasta y firma.' },
            { title: 'Transformación del flujo BIM', text: 'De tareas sueltas automatizadas a procesos de proyecto rediseñados.' },
            { title: 'Impacto en el proyecto', text: 'Menos horas en lo repetitivo, más tiempo para decidir mejor.' },
          ]}
        />
      }
      cta={{
        title: '¿Quieres incorporar la IA a tu forma de trabajar?',
        text: 'Te ayudamos a elegir entre el máster, las microcredenciales de IA o un itinerario para tu equipo.',
      }}
    >
      <Section field="white" labelledBy="enfoque-title">
        <SectionHead
          eyebrow="Nuestro enfoque"
          title={<span id="enfoque-title">Cinco principios para formar en IA</span>}
          lead="Como escuela de negocios del ámbito tecnológico, nos interesa menos dominar una herramienta concreta y más formar a quien decide cómo, cuándo y para qué se usa."
        />
        <ol className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 mt-12">
          {PRINCIPLES.map((p, i) => (
            <li key={p.title}>
              <Reveal delay={(i % 3) * 0.08} className="ui-card h-full p-7">
                <span className="font-kinetic font-bold text-2xl text-[#0063e6] tabular-nums">{String(i + 1).padStart(2, '0')}</span>
                <h3 className="font-kinetic font-bold text-lg mt-4 leading-snug">{p.title}</h3>
                <p className="text-sm text-white/60 leading-relaxed mt-2">{p.text}</p>
              </Reveal>
            </li>
          ))}
          <li>
            <Reveal delay={0.16} className="field-navy rounded-2xl h-full p-7 flex flex-col">
              <Quote className="w-7 h-7 text-[#ffba08]" aria-hidden="true" />
              <p className="font-kinetic font-bold text-2xl leading-tight mt-5">«La IA propone, tú decides.»</p>
              <p className="text-sm text-[#c9d9f0] leading-relaxed mt-3">La idea que guía cómo trabajamos la IA en clase y en el proyecto.</p>
            </Reveal>
          </li>
        </ol>
      </Section>

      <Section field="tint" labelledBy="oferta-title">
        <SectionHead
          eyebrow="Programas"
          title={<span id="oferta-title">La IA, en toda nuestra oferta</span>}
          lead="Integramos la IA en los másteres, en microcredenciales específicas y en los servicios a empresas."
        />
        <ul className="grid md:grid-cols-3 gap-4 mt-12">
          {OFFER.map((o, i) => (
            <li key={o.title}>
              <Reveal delay={i * 0.08} className="h-full">
                <Link href={o.href} className="group ui-card h-full p-7 flex flex-col hover:ring-2 hover:ring-[#0063e6]/40 transition-shadow">
                  <o.icon className="w-6 h-6 text-[#0063e6]" strokeWidth={1.7} aria-hidden="true" />
                  <h3 className="font-kinetic font-bold text-lg mt-5">{o.title}</h3>
                  <p className="text-sm text-white/60 leading-relaxed mt-2 flex-1">{o.text}</p>
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0052cc] mt-6">
                    {o.cta}
                    <ArrowUpRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
                  </span>
                </Link>
              </Reveal>
            </li>
          ))}
        </ul>
      </Section>

      <Section field="white" labelledBy="aprender-title">
        <div className="grid lg:grid-cols-[1fr_1.3fr] gap-10 lg:gap-16">
          <SectionHead eyebrow="Aprender con IA" title={<span id="aprender-title">Learning by Working, también con IA</span>} />
          <ol className="space-y-3">
            {LEARN.map((l, i) => (
              <li key={l.title}>
                <Reveal delay={i * 0.08} className="ui-card p-6 flex gap-5">
                  <span className="font-kinetic font-bold text-xl text-[#0063e6] tabular-nums">{String(i + 1).padStart(2, '0')}</span>
                  <div>
                    <h3 className="font-kinetic font-bold text-base md:text-lg">{l.title}</h3>
                    <p className="text-sm text-white/60 leading-relaxed mt-1.5">{l.text}</p>
                  </div>
                </Reveal>
              </li>
            ))}
          </ol>
        </div>
      </Section>

      <Section field="tint" labelledBy="carrera-title">
        <Reveal className="max-w-3xl mx-auto text-center">
          <p className="text-xs font-semibold tracking-[0.2em] uppercase text-[var(--signal)]">Desarrollo profesional</p>
          <h2 id="carrera-title" className="font-kinetic font-bold text-3xl md:text-5xl leading-[1.12] mt-4 text-balance">
            La tecnología cambia. El liderazgo sigue siendo humano.
          </h2>
          <p className="text-white/60 text-base md:text-lg leading-relaxed mt-6">
            Las empresas colaboradoras nos cuentan qué perfiles necesitan, y ajustamos los contenidos de IA a lo que se pide en los equipos
            de proyecto. Así, nuestros alumnos llegan al mercado sabiendo usar la IA y sabiendo dirigir a quien la usa.
          </p>
        </Reveal>
      </Section>
    </ConoceShell>
  );
}
