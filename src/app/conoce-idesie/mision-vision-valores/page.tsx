import { Briefcase, Eye, Hammer, Lightbulb, ShieldCheck, Target, Search } from 'lucide-react';
import Reveal, { SectionHead } from '@/components/home/Reveal';
import { CtaBand, SubPageShell } from '@/components/home/SubPage';
import { CONOCE_EYEBROW, ConoceHero, ConoceNav } from '@/components/home/Conoce';
import { CONOCE_BASE, conoceMetadata } from '@/lib/conoce';
import { CONTACT } from '@/lib/bim';

export const metadata = conoceMetadata(
  `${CONOCE_BASE}/mision-vision-valores`,
  'Misión, visión y valores',
  'La misión, la visión y los valores de IDESIE Business & Tech School, escuela de negocios del ámbito tecnológico especializada en BIM.',
);

const VALUES = [
  {
    icon: Hammer,
    title: 'Aprender trabajando',
    text: 'Learning by Working: proyectos reales y tutores en activo desde el primer día.',
  },
  {
    icon: Briefcase,
    title: 'Conexión con la empresa',
    text: 'La formación se diseña con el sector y para el sector.',
  },
  {
    icon: Lightbulb,
    title: 'Innovación',
    text: 'Incorporamos de forma continua la tecnología y la inteligencia artificial al flujo de trabajo BIM.',
  },
  {
    icon: ShieldCheck,
    title: 'Rigor y acreditación independiente',
    text: 'Las competencias las certifica una entidad externa, no solo la escuela.',
  },
  {
    icon: Search,
    title: 'Transparencia',
    text: 'Información clara sobre programas, precios, resultados y uso de los fondos públicos.',
  },
];

export default function MisionPage() {
  return (
    <SubPageShell>
      <ConoceHero
        eyebrow={CONOCE_EYEBROW}
        title="Misión, visión y valores"
        lead={`${CONTACT.slogan}: eso es lo que nos mueve desde 2011, y estos son los principios con los que lo hacemos.`}
      />
      <ConoceNav current="mision-vision-valores" />

      <section aria-label="Misión y visión" className="field-white px-4 md:px-6 py-16 md:py-24">
        <div className="max-w-6xl mx-auto grid md:grid-cols-2 gap-5">
          <Reveal className="field-navy rounded-2xl p-8 md:p-10 h-full">
            <Target className="w-8 h-8 text-[var(--yellow)]" aria-hidden="true" />
            <h2 className="font-kinetic font-bold text-2xl md:text-3xl mt-5">Misión</h2>
            <p className="text-[#c9d9f0] text-lg leading-relaxed mt-4">
              Proyectar el futuro de ingenieros y arquitectos con una formación práctica, conectada con la empresa y orientada a la
              empleabilidad en la transformación digital del sector de la construcción.
            </p>
          </Reveal>
          <Reveal delay={0.1} className="field-navy rounded-2xl p-8 md:p-10 h-full">
            <Eye className="w-8 h-8 text-[var(--yellow)]" aria-hidden="true" />
            <h2 className="font-kinetic font-bold text-2xl md:text-3xl mt-5">Visión</h2>
            <p className="text-[#c9d9f0] text-lg leading-relaxed mt-4">
              Ser la escuela de referencia en la formación y certificación de perfiles BIM, reconocida por las empresas del sector por la
              preparación real de su alumnado.
            </p>
          </Reveal>
        </div>
      </section>

      <section aria-labelledby="valores-title" className="field-tint px-4 md:px-6 py-16 md:py-24">
        <div className="max-w-6xl mx-auto">
          <SectionHead
            eyebrow="Valores"
            title={<span id="valores-title">Cinco principios que se notan en el aula y en la obra</span>}
          />
          <ul className="mt-12 grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {VALUES.map((v, i) => (
              <li key={v.title} className="h-full">
                <Reveal delay={i * 0.06} className="h-full ui-card p-6">
                  <v.icon className="w-6 h-6 text-[var(--signal)]" aria-hidden="true" />
                  <h3 className="font-kinetic font-bold text-base leading-snug mt-4">{v.title}</h3>
                  <p className="text-sm text-white/60 leading-relaxed mt-2">{v.text}</p>
                </Reveal>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <CtaBand
        title="Forma parte de una escuela que aprende trabajando"
        text="Te orientamos sobre el máster, el formato online o las microcredenciales según tu experiencia."
        pack="Conoce IDESIE · Misión"
      />
    </SubPageShell>
  );
}
