import Link from 'next/link';
import { ArrowUpRight, Compass, FileText, Leaf, Sparkles, Users } from 'lucide-react';
import ConoceShell, { conoceMetadata } from '@/components/conoce/ConoceShell';
import Reveal, { SectionHead } from '@/components/home/Reveal';
import Section from '@/components/home/Section';
import { CONTACT } from '@/lib/bim';
import { CONOCE_SECTIONS } from '@/lib/conoce';

const PATH = '/conoce-idesie';

export const metadata = conoceMetadata(
  PATH,
  'Conoce IDESIE: escuela de negocios del ámbito tecnológico',
  'Desde 2011 formamos en Madrid a ingenieros y arquitectos para dirigir la transformación digital de la construcción. Misión, transparencia, IA, diversidad y sostenibilidad.',
);

const STATS = [
  { value: '2011', label: 'año de constitución de la escuela' },
  { value: '3.600+', label: 'alumnos formados' },
  { value: '~50', label: 'empresas colaboradoras' },
  { value: '100 %', label: 'inserción laboral' },
];

const CARDS: Record<string, { icon: typeof Compass; text: string }> = {
  '/conoce-idesie/mision-vision-valores': {
    icon: Compass,
    text: 'Para qué existimos, hacia dónde vamos y los principios con los que formamos a ingenieros y arquitectos.',
  },
  '/conoce-idesie/transparencia': {
    icon: FileText,
    text: 'Información institucional, organizativa y de interés para el alumnado, conforme a la normativa de transparencia.',
  },
  '/conoce-idesie/ia': {
    icon: Sparkles,
    text: 'Cómo integramos la inteligencia artificial en la formación, la práctica profesional y el criterio de nuestros alumnos.',
  },
  '/conoce-idesie/diversidad': { icon: Users, text: 'Una comunidad abierta y respetuosa, en la que cada trayectoria profesional suma.' },
  '/conoce-idesie/sostenibilidad': {
    icon: Leaf,
    text: 'Personas, planeta y propósito: el papel de la tecnología en una construcción más responsable.',
  },
};

export default function ConoceIdesiePage() {
  return (
    <ConoceShell
      current={PATH}
      title="Conoce IDESIE"
      lead="Somos una escuela de negocios del ámbito tecnológico. Desde Madrid formamos a ingenieros y arquitectos para dirigir la transformación digital del sector de la construcción."
      cta={{
        title: '¿Quieres conocernos en persona?',
        text: `Ven a vernos a ${CONTACT.address} o agenda una llamada y te contamos cómo trabajamos.`,
      }}
    >
      <section aria-label="IDESIE en cifras" className="field-white px-4 md:px-6 py-10 md:py-12">
        <dl className="max-w-6xl mx-auto grid grid-cols-2 lg:grid-cols-4 gap-y-8 gap-x-6">
          {STATS.map((s) => (
            <div key={s.label} className="flex flex-col-reverse">
              <dt className="text-sm text-white/60 mt-1.5">{s.label}</dt>
              <dd className="font-kinetic font-bold text-4xl md:text-5xl leading-none">{s.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <Section field="tint" labelledBy="quienes-title">
        <div className="grid lg:grid-cols-[1fr_1.25fr] gap-10 lg:gap-20">
          <SectionHead eyebrow="Quiénes somos" title={<span id="quienes-title">Negocio y tecnología, en la misma aula</span>} />
          <Reveal delay={0.08} className="space-y-5 text-base md:text-lg text-white/60 leading-relaxed">
            <p>
              IDESIE Business &amp; Tech School nació en Madrid en 2011 para formar a los profesionales que el sector AEC (arquitectura,
              ingeniería y construcción) necesitaba ante la llegada del BIM. Fuimos de los primeros en España en ofrecer un máster en esta
              metodología.
            </p>
            <p>
              Hoy combinamos la visión de una escuela de negocios (dirección de proyectos, gestión de equipos, relación con el cliente) con
              la especialización técnica: modelado, coordinación, automatización e inteligencia artificial aplicadas al ciclo de vida del
              edificio y la infraestructura.
            </p>
            <p>
              Lo hacemos con un método propio,{' '}
              <Link href="/metodologia" className="font-semibold text-[#0a1f44] underline underline-offset-4 decoration-[#0063e6]/40 hover:decoration-[#0063e6]">
                Learning by Working
              </Link>
              : proyectos reales de empresas, tutores en activo y competencias certificadas por entidades independientes.
            </p>
          </Reveal>
        </div>
      </Section>

      <Section field="white" labelledBy="define-title">
        <SectionHead eyebrow="Explora" title={<span id="define-title">Lo que nos define</span>} />
        <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 mt-12">
          {CONOCE_SECTIONS.filter((s) => CARDS[s.href]).map((s, i) => {
            const card = CARDS[s.href];
            const Icon = card.icon;
            return (
              <li key={s.href}>
                <Reveal delay={(i % 3) * 0.08} className="h-full">
                  <Link
                    href={s.href}
                    className="group ui-card h-full p-7 flex flex-col hover:ring-2 hover:ring-[#0063e6]/40 focus-visible:ring-2 transition-shadow"
                  >
                    <span className="w-11 h-11 rounded-xl bg-[#0063e6]/10 text-[#0063e6] grid place-items-center" aria-hidden="true">
                      <Icon className="w-5 h-5" />
                    </span>
                    <h3 className="font-kinetic font-bold text-lg mt-6">{s.label}</h3>
                    <p className="text-sm text-white/60 leading-relaxed mt-2 flex-1">{card.text}</p>
                    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0052cc] mt-6">
                      Saber más
                      <ArrowUpRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
                    </span>
                  </Link>
                </Reveal>
              </li>
            );
          })}
          <li>
            <Reveal delay={0.16} className="h-full">
              <Link href="/contacto" className="group field-navy rounded-2xl h-full p-7 flex flex-col">
                <h3 className="font-kinetic font-bold text-lg">¿Hablamos?</h3>
                <p className="text-sm text-[#c9d9f0] leading-relaxed mt-2 flex-1">
                  Escríbenos, llámanos al {CONTACT.phone} o agenda una llamada con admisiones.
                </p>
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#ffba08] mt-6">
                  Contacto
                  <ArrowUpRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
                </span>
              </Link>
            </Reveal>
          </li>
        </ul>
      </Section>
    </ConoceShell>
  );
}
