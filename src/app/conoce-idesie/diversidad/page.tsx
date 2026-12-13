import { Handshake, HeartHandshake, MessagesSquare, ShieldAlert, Users } from 'lucide-react';
import ConoceShell, { conoceMetadata } from '@/components/conoce/ConoceShell';
import Reveal, { SectionHead } from '@/components/home/Reveal';
import Section from '@/components/home/Section';
import { CONTACT } from '@/lib/bim';

const PATH = '/conoce-idesie/diversidad';

export const metadata = conoceMetadata(
  PATH,
  'Diversidad en IDESIE: un entorno abierto',
  'Respeto, diálogo y comunidad: así trabajamos la diversidad en el aula, con formatos accesibles y tolerancia cero con la discriminación y el acoso.',
);

const PRINCIPLES = [
  {
    icon: Users,
    title: 'Igual dignidad',
    text: 'Todas las personas merecen el mismo respeto, sea cual sea su origen, género, edad, creencias, capacidades u orientación.',
  },
  { icon: MessagesSquare, title: 'Diálogo y libertad', text: 'Las opiniones distintas enriquecen el debate. Nunca justifican una falta de respeto.' },
  { icon: Handshake, title: 'Cooperación', text: 'En un proyecto BIM nadie trabaja solo: el aula funciona como un equipo multidisciplinar.' },
  { icon: HeartHandshake, title: 'Pertenencia', text: 'Alumnos, profesores, empresas y antiguos alumnos forman una misma comunidad profesional.' },
];

const CLASSROOM = [
  {
    title: 'Disciplinas',
    text: 'Arquitectos, ingenieros de distintas ramas y profesionales de la construcción comparten aula y proyecto, como en un equipo real.',
  },
  {
    title: 'Trayectorias',
    text: 'Recién titulados y profesionales con años de experiencia: cada perfil aporta una forma distinta de ver el mismo problema.',
  },
  { title: 'Países', text: 'Con la formación online y nuestras alianzas en Latinoamérica, la comunidad IDESIE va más allá de Madrid.' },
];

const FORMATS = [
  { title: 'Blended', text: '50 % presencial y 50 % online, para compaginar el máster con el trabajo en empresa.' },
  { title: 'Online', text: 'A ritmo propio, desde cualquier lugar.' },
  { title: 'Microcredenciales', text: 'Módulos cortos para formarte por etapas, a tu medida.' },
];

export default function DiversidadPage() {
  return (
    <ConoceShell
      current={PATH}
      title="Un entorno abierto, en el que cada trayectoria suma"
      lead="Los mejores proyectos nacen de equipos diversos. Por eso queremos que IDESIE sea un lugar donde cualquier ingeniero o arquitecto se sienta bienvenido, respetado y parte del equipo."
      cta={{
        title: '¿Tienes alguna pregunta?',
        text: 'Cuéntanos tu situación y te ayudamos a encontrar el formato que mejor encaja contigo.',
        href: '/contacto',
        label: 'Contactar',
      }}
    >
      <Section field="white" labelledBy="principios-title">
        <SectionHead
          eyebrow="Nuestros principios"
          title={<span id="principios-title">Respeto, diálogo y comunidad</span>}
          lead="La diversidad forma parte de nuestros valores y de nuestra misión: formar profesionales que lideren equipos con impacto positivo en el sector."
        />
        <ul className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-12">
          {PRINCIPLES.map((p, i) => (
            <li key={p.title}>
              <Reveal delay={i * 0.06} className="ui-card h-full p-7">
                <p.icon className="w-6 h-6 text-[#0063e6]" strokeWidth={1.7} aria-hidden="true" />
                <h3 className="font-kinetic font-bold text-lg mt-5">{p.title}</h3>
                <p className="text-sm text-white/60 leading-relaxed mt-2">{p.text}</p>
              </Reveal>
            </li>
          ))}
        </ul>
      </Section>

      <Section field="tint" labelledBy="aula-title">
        <div className="grid lg:grid-cols-2 gap-14 lg:gap-20">
          <div>
            <SectionHead eyebrow="En el aula" title={<span id="aula-title">Diversidad que se trabaja en equipo</span>} />
            <ul className="mt-10 divide-y divide-[#0a1f44]/10 border-y border-[#0a1f44]/10">
              {CLASSROOM.map((c) => (
                <li key={c.title} className="py-6">
                  <h3 className="font-kinetic font-bold text-lg">{c.title}</h3>
                  <p className="text-sm md:text-base text-white/60 leading-relaxed mt-1.5">{c.text}</p>
                </li>
              ))}
            </ul>
          </div>
          <Reveal delay={0.08} className="field-navy rounded-3xl p-8 md:p-10 self-start">
            <p className="text-xs font-semibold tracking-[0.2em] uppercase text-[var(--signal)]">Formación accesible</p>
            <h2 className="font-kinetic font-bold text-2xl md:text-3xl mt-4">Formatos para cada situación</h2>
            <p className="text-[#c9d9f0] leading-relaxed mt-4">
              No todo el mundo puede dejarlo todo para estudiar. Ofrecemos formatos pensados para compaginar la formación con el trabajo y
              la vida personal.
            </p>
            <ul className="mt-8 space-y-4">
              {FORMATS.map((f) => (
                <li key={f.title} className="rounded-2xl bg-[#123069] p-5">
                  <p className="font-kinetic font-bold">{f.title}</p>
                  <p className="text-sm text-[#c9d9f0] mt-1">{f.text}</p>
                </li>
              ))}
            </ul>
          </Reveal>
        </div>
      </Section>

      <section aria-labelledby="tolerancia-title" className="field-white px-4 md:px-6 py-16 md:py-20">
        <Reveal className="max-w-6xl mx-auto rounded-3xl border-2 border-[#0a1f44] p-8 md:p-12 flex flex-col md:flex-row gap-6 md:gap-10">
          <ShieldAlert className="w-10 h-10 shrink-0 text-[#0063e6]" strokeWidth={1.6} aria-hidden="true" />
          <div>
            <h2 id="tolerancia-title" className="font-kinetic font-bold text-2xl md:text-3xl">
              Tolerancia cero con la discriminación y el acoso
            </h2>
            <p className="text-white/60 text-base md:text-lg leading-relaxed mt-4 max-w-3xl">
              En IDESIE no se tolera ninguna forma de discriminación ni de acoso, tampoco en el campus virtual ni en las empresas donde se
              desarrollan los proyectos. Si vives o presencias una situación así, escríbenos a{' '}
              <a href={`mailto:${CONTACT.email}`} className="link-inline">{CONTACT.email}</a>. Trataremos tu comunicación con
              confidencialidad.
            </p>
          </div>
        </Reveal>
      </section>
    </ConoceShell>
  );
}
