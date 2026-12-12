import { Globe2, Handshake, HeartHandshake, MessagesSquare, ShieldAlert, Clock } from 'lucide-react';
import Reveal, { SectionHead } from '@/components/home/Reveal';
import { CtaBand, SubPageShell } from '@/components/home/SubPage';
import { CONOCE_EYEBROW, ConoceHero, ConoceNav } from '@/components/home/Conoce';
import { CONOCE_BASE, conoceMetadata } from '@/lib/conoce';
import { CONTACT } from '@/lib/bim';

export const metadata = conoceMetadata(
  `${CONOCE_BASE}/diversidad`,
  'Diversidad en IDESIE',
  'IDESIE es una comunidad abierta y respetuosa: ingenieros y arquitectos de distintas trayectorias, especialidades y países aprendiendo juntos.',
);

const PRINCIPLES = [
  {
    icon: HeartHandshake,
    title: 'Igual dignidad',
    text: 'Todas las personas merecen el mismo respeto, sea cual sea su origen, género, edad, creencias, capacidades u orientación.',
  },
  {
    icon: MessagesSquare,
    title: 'Diálogo y libertad',
    text: 'Las opiniones distintas enriquecen el debate. Nunca justifican una falta de respeto.',
  },
  {
    icon: Handshake,
    title: 'Cooperación',
    text: 'En un proyecto BIM nadie trabaja solo: el aula funciona como un equipo multidisciplinar.',
  },
  {
    icon: Globe2,
    title: 'Pertenencia',
    text: 'Alumnos, profesores, empresas y antiguos alumnos forman una misma comunidad profesional.',
  },
];

const DIVERSITY = [
  {
    title: 'Disciplinas',
    text: 'Arquitectos, ingenieros de distintas ramas y profesionales de la construcción comparten aula y proyecto, como en un equipo real.',
  },
  {
    title: 'Trayectorias',
    text: 'Recién titulados y profesionales con años de experiencia: cada perfil aporta una forma distinta de ver el mismo problema.',
  },
  {
    title: 'Países',
    text: 'Con la formación online y nuestras alianzas en Latinoamérica, la comunidad IDESIE va más allá de Madrid.',
  },
];

const FORMATS = [
  { title: 'Blended', text: '50 % presencial y 50 % online, para compaginar el máster con el trabajo en empresa.' },
  { title: 'Online', text: 'A ritmo propio, desde cualquier lugar.' },
  { title: 'Microcredenciales', text: 'Módulos cortos para formarte por etapas, a tu medida.' },
];

export default function DiversidadPage() {
  return (
    <SubPageShell>
      <ConoceHero
        eyebrow={CONOCE_EYEBROW}
        title="Un entorno abierto, en el que cada trayectoria suma"
        lead="Los mejores proyectos nacen de equipos diversos. Por eso queremos que IDESIE sea un lugar donde cualquier ingeniero o arquitecto se sienta bienvenido, respetado y parte del equipo."
      />
      <ConoceNav current="diversidad" />

      <section aria-labelledby="principios-title" className="field-white px-4 md:px-6 py-16 md:py-24">
        <div className="max-w-6xl mx-auto">
          <SectionHead
            eyebrow="Nuestros principios"
            title={<span id="principios-title">Respeto, diálogo y comunidad</span>}
            lead="La diversidad forma parte de nuestros valores y de nuestra misión: formar profesionales que lideren equipos con impacto positivo en el sector."
          />
          <ul className="mt-12 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {PRINCIPLES.map((p, i) => (
              <li key={p.title} className="h-full">
                <Reveal delay={i * 0.06} className="h-full ui-card p-6">
                  <p.icon className="w-6 h-6 text-[var(--signal)]" aria-hidden="true" />
                  <h3 className="font-kinetic font-bold text-base mt-4">{p.title}</h3>
                  <p className="text-sm text-white/60 leading-relaxed mt-2">{p.text}</p>
                </Reveal>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-labelledby="aula-title" className="field-tint px-4 md:px-6 py-16 md:py-24">
        <div className="max-w-6xl mx-auto grid lg:grid-cols-2 gap-12">
          <div>
            <SectionHead eyebrow="En el aula" title={<span id="aula-title">Diversidad que se trabaja en equipo</span>} />
            <ul className="mt-8 space-y-4">
              {DIVERSITY.map((d, i) => (
                <li key={d.title}>
                  <Reveal delay={i * 0.08} className="ui-card p-6">
                    <h3 className="font-kinetic font-bold text-base">{d.title}</h3>
                    <p className="text-sm text-white/60 leading-relaxed mt-2">{d.text}</p>
                  </Reveal>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <SectionHead eyebrow="Formación accesible" title="Formatos para cada situación" />
            <Reveal className="mt-8 field-navy rounded-2xl p-7 md:p-8">
              <Clock className="w-7 h-7 text-[var(--yellow)]" aria-hidden="true" />
              <p className="text-[#c9d9f0] leading-relaxed mt-4">
                No todo el mundo puede dejarlo todo para estudiar. Ofrecemos formatos pensados para compaginar la formación con el trabajo y
                la vida personal.
              </p>
              <ul className="mt-6 space-y-4">
                {FORMATS.map((f) => (
                  <li key={f.title} className="border-t border-white/15 pt-4">
                    <p className="font-kinetic font-bold text-[var(--yellow)]">{f.title}</p>
                    <p className="text-sm text-[#c9d9f0] mt-1">{f.text}</p>
                  </li>
                ))}
              </ul>
            </Reveal>
          </div>
        </div>
      </section>

      <section aria-labelledby="tolerancia-title" className="field-white px-4 md:px-6 py-16 md:py-20">
        <Reveal className="max-w-4xl mx-auto ui-card p-7 md:p-10 border-l-4 border-[var(--signal)]">
          <ShieldAlert className="w-7 h-7 text-[var(--signal)]" aria-hidden="true" />
          <h2 id="tolerancia-title" className="font-kinetic font-bold text-xl md:text-2xl mt-4">
            Tolerancia cero con la discriminación y el acoso
          </h2>
          <p className="text-white/70 leading-relaxed mt-4">
            En IDESIE no se tolera ninguna forma de discriminación ni de acoso, tampoco en el campus virtual ni en las empresas donde se
            desarrollan los proyectos. Si vives o presencias una situación así, escríbenos a{' '}
            <a href={`mailto:${CONTACT.email}`} className="underline underline-offset-4">
              {CONTACT.email}
            </a>
            . Trataremos tu comunicación con confidencialidad.
          </p>
        </Reveal>
      </section>

      <CtaBand
        title="¿Tienes alguna pregunta?"
        text="Cuéntanos tu situación y te ayudamos a encontrar el formato que mejor encaja contigo."
        label="Contactar"
        pack="Conoce IDESIE · Diversidad"
      />
    </SubPageShell>
  );
}
