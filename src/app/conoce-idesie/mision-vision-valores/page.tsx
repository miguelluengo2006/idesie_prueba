import { BadgeCheck, Building2, Eye as EyeIcon, Hammer, Lightbulb, ScrollText, Target } from 'lucide-react';
import ConoceShell, { conoceMetadata } from '@/components/conoce/ConoceShell';
import Reveal, { SectionHead } from '@/components/home/Reveal';
import Section from '@/components/home/Section';

const PATH = '/conoce-idesie/mision-vision-valores';

export const metadata = conoceMetadata(
  PATH,
  'Misión, visión y valores de IDESIE',
  'Proyectamos el futuro de ingenieros y arquitectos con una formación práctica, conectada con la empresa y orientada a la empleabilidad.',
);

const VALUES = [
  { icon: Hammer, title: 'Aprender trabajando', text: 'Learning by Working: proyectos reales y tutores en activo desde el primer día.' },
  { icon: Building2, title: 'Conexión con la empresa', text: 'La formación se diseña con el sector y para el sector.' },
  { icon: Lightbulb, title: 'Innovación', text: 'Incorporamos de forma continua la tecnología y la inteligencia artificial al flujo de trabajo BIM.' },
  { icon: BadgeCheck, title: 'Rigor y acreditación independiente', text: 'Las competencias las certifica una entidad externa, no solo la escuela.' },
  { icon: ScrollText, title: 'Transparencia', text: 'Información clara sobre programas, precios, resultados y uso de los fondos públicos.' },
];

export default function MisionVisionValoresPage() {
  return (
    <ConoceShell
      current={PATH}
      title="Misión, visión y valores"
      lead="Proyectamos el futuro de ingenieros y arquitectos: eso es lo que nos mueve desde 2011, y estos son los principios con los que lo hacemos."
      cta={{
        title: 'Forma parte de una escuela que aprende trabajando',
        text: 'Te orientamos sobre el máster, el formato online o las microcredenciales según tu experiencia.',
      }}
    >
      <section aria-label="Misión y visión" className="field-white px-4 md:px-6 py-16 md:py-24">
        <div className="max-w-6xl mx-auto grid md:grid-cols-2 gap-4">
          <Reveal className="h-full">
            <div className="field-navy rounded-3xl h-full p-8 md:p-12">
              <Target className="w-8 h-8 text-[var(--signal)]" strokeWidth={1.6} aria-hidden="true" />
              <h2 className="font-kinetic font-bold text-2xl md:text-3xl mt-6">Misión</h2>
              <p className="text-[#dce8ff] text-lg leading-relaxed mt-4">
                Proyectar el futuro de ingenieros y arquitectos con una formación práctica, conectada con la empresa y orientada a la
                empleabilidad en la transformación digital del sector de la construcción.
              </p>
            </div>
          </Reveal>
          <Reveal delay={0.08} className="h-full">
            <div className="ui-card rounded-3xl h-full p-8 md:p-12">
              <EyeIcon className="w-8 h-8 text-[#0063e6]" strokeWidth={1.6} aria-hidden="true" />
              <h2 className="font-kinetic font-bold text-2xl md:text-3xl mt-6">Visión</h2>
              <p className="text-white/60 text-lg leading-relaxed mt-4">
                Ser la escuela de referencia en la formación y certificación de perfiles BIM, reconocida por las empresas del sector por la
                preparación real de su alumnado.
              </p>
            </div>
          </Reveal>
        </div>
      </section>

      <Section field="tint" labelledBy="valores-title">
        <SectionHead eyebrow="Valores" title={<span id="valores-title">Cinco principios que se notan en el aula y en la obra</span>} />
        <ul className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4 mt-12">
          {VALUES.map((v, i) => (
            <li key={v.title}>
              <Reveal delay={i * 0.06} className="ui-card h-full p-6">
                <v.icon className="w-6 h-6 text-[#0063e6]" strokeWidth={1.7} aria-hidden="true" />
                <h3 className="font-kinetic font-bold text-base mt-5 leading-snug">{v.title}</h3>
                <p className="text-sm text-white/60 leading-relaxed mt-2">{v.text}</p>
              </Reveal>
            </li>
          ))}
        </ul>
      </Section>
    </ConoceShell>
  );
}
