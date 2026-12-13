import Link from 'next/link';
import { ArrowUpRight, Briefcase, Database, Landmark, Laptop, MonitorSmartphone, Recycle, RefreshCcw, Zap } from 'lucide-react';
import ConoceShell, { HeroTriad, conoceMetadata } from '@/components/conoce/ConoceShell';
import Reveal, { SectionHead } from '@/components/home/Reveal';
import Section from '@/components/home/Section';

const PATH = '/conoce-idesie/sostenibilidad';

export const metadata = conoceMetadata(
  PATH,
  'Sostenibilidad en IDESIE: construir mejor empieza por formar mejor',
  'Personas, planeta y propósito: el BIM como herramienta para una construcción más eficiente y los Objetivos de Desarrollo Sostenible a los que contribuye IDESIE.',
);

const BIM = [
  { icon: Zap, title: 'Diseño eficiente', text: 'Los modelos permiten analizar energía, materiales y alternativas de diseño antes de construir.' },
  { icon: Recycle, title: 'Menos errores y residuos', text: 'Coordinar disciplinas sobre un modelo común detecta conflictos en la oficina, no en la obra.' },
  { icon: RefreshCcw, title: 'Ciclo de vida completo', text: 'Formamos en operación y mantenimiento: el edificio se gestiona con datos durante toda su vida útil.' },
  { icon: Database, title: 'Información fiable', text: 'La gestión de la información según la ISO 19650 hace que las decisiones se tomen con datos trazables.' },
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

const HOME = [
  { icon: Laptop, title: 'Formación online y blended', text: 'Menos desplazamientos gracias a los formatos online y al 50 % online del máster blended.' },
  { icon: MonitorSmartphone, title: 'Campus virtual', text: 'Materiales, entregas y tutorías en formato digital.' },
  { icon: Briefcase, title: 'Empleo de calidad', text: 'Prácticas en empresa y seguimiento de la inserción laboral de cada promoción.' },
];

const ODS = [
  { n: 4, label: 'Educación de calidad', color: '#c5192d' },
  { n: 8, label: 'Trabajo decente y crecimiento económico', color: '#a21942' },
  { n: 9, label: 'Industria, innovación e infraestructura', color: '#fd6925' },
  { n: 11, label: 'Ciudades y comunidades sostenibles', color: '#fd9d24' },
  { n: 13, label: 'Acción por el clima', color: '#3f7e44' },
];

export default function SostenibilidadPage() {
  return (
    <ConoceShell
      current={PATH}
      title={
        <>
          Sostenibilidad en IDESIE: <span className="text-[#0063e6]">construir mejor</span> empieza por formar mejor
        </>
      }
      lead="La sostenibilidad va desde el impacto de un edificio en su entorno hasta cómo se trata a las personas que lo diseñan y lo construyen. Como escuela del ámbito tecnológico, nuestra forma de contribuir es formar a quien toma esas decisiones."
      heroExtra={
        <HeroTriad
          items={[
            { title: 'Personas', text: 'Formación que genera empleo de calidad y talento para el sector.' },
            { title: 'Planeta', text: 'Tecnología para diseñar, construir y operar con menos recursos.' },
            { title: 'Propósito', text: 'Profesionales que entienden el impacto de sus decisiones.' },
          ]}
        />
      }
      cta={{
        title: 'Forma parte de la construcción digital y sostenible',
        text: 'Descubre qué programa encaja contigo o cómo podemos ayudar a tu empresa.',
      }}
    >
      <Section field="white" labelledBy="bim-title">
        <SectionHead
          eyebrow="Tecnología con impacto"
          title={<span id="bim-title">El BIM, una herramienta para la sostenibilidad</span>}
          lead="La digitalización no es un fin en sí misma: es la manera más eficaz de reducir errores, recursos y residuos en la construcción."
        />
        <ul className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-12">
          {BIM.map((b, i) => (
            <li key={b.title}>
              <Reveal delay={i * 0.06} className="ui-card h-full p-7">
                <b.icon className="w-6 h-6 text-[#0063e6]" strokeWidth={1.7} aria-hidden="true" />
                <h3 className="font-kinetic font-bold text-lg mt-5">{b.title}</h3>
                <p className="text-sm text-white/60 leading-relaxed mt-2">{b.text}</p>
              </Reveal>
            </li>
          ))}
        </ul>
      </Section>

      <Section field="tint" labelledBy="accion-title">
        <SectionHead eyebrow="Ámbitos de acción" title={<span id="accion-title">Ideas que llegan a la obra</span>} />
        <ul className="grid md:grid-cols-3 gap-4 mt-12">
          {ACTION.map((a, i) => (
            <li key={a.title}>
              <Reveal delay={i * 0.08} className="ui-card h-full p-7 flex flex-col">
                <h3 className="font-kinetic font-bold text-xl">{a.title}</h3>
                <p className="text-sm text-white/60 leading-relaxed mt-3 flex-1">{a.text}</p>
                <Link href={a.href} className="group inline-flex items-center gap-1.5 text-sm font-semibold text-[#0052cc] mt-6 self-start">
                  {a.cta}
                  <ArrowUpRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
                </Link>
              </Reveal>
            </li>
          ))}
        </ul>
      </Section>

      <Section field="white" labelledBy="casa-title">
        <div className="grid lg:grid-cols-2 gap-14 lg:gap-20">
          <div>
            <SectionHead eyebrow="En casa" title={<span id="casa-title">Una escuela que aplica lo que enseña</span>} />
            <ul className="mt-10 space-y-5">
              {HOME.map((h) => (
                <li key={h.title} className="flex gap-4">
                  <h.icon className="w-5 h-5 mt-1 shrink-0 text-[#0063e6]" aria-hidden="true" />
                  <div>
                    <h3 className="font-kinetic font-bold">{h.title}</h3>
                    <p className="text-sm text-white/60 leading-relaxed mt-1">{h.text}</p>
                  </div>
                </li>
              ))}
              <li className="flex gap-4">
                <Landmark className="w-5 h-5 mt-1 shrink-0 text-[#0063e6]" aria-hidden="true" />
                <div>
                  <h3 className="font-kinetic font-bold">Buen gobierno</h3>
                  <p className="text-sm text-white/60 leading-relaxed mt-1">
                    Información pública sobre la entidad, sus resultados y sus responsables en el{' '}
                    <Link href="/conoce-idesie/transparencia" className="link-inline">portal de transparencia</Link>.
                  </p>
                </div>
              </li>
            </ul>
          </div>
          <div>
            <SectionHead eyebrow="Agenda 2030" title={<span id="ods-title">Los Objetivos de Desarrollo Sostenible a los que contribuimos</span>} />
            <ul aria-labelledby="ods-title" className="mt-10 space-y-2.5">
              {ODS.map((o) => (
                <li key={o.n} className="flex items-center gap-4 rounded-2xl bg-[#eef3fc] p-3 pr-5">
                  <span
                    className="w-12 h-12 shrink-0 rounded-xl grid place-items-center font-kinetic font-bold text-xl text-[#fff]"
                    style={{ background: o.color }}
                    aria-hidden="true"
                  >
                    {o.n}
                  </span>
                  <span className="text-sm md:text-base font-medium text-[#0a1f44]">
                    ODS {o.n} · {o.label}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Section>
    </ConoceShell>
  );
}
