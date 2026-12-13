import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight, Briefcase, GraduationCap, Star, Users } from 'lucide-react';
import Reveal, { SectionHead } from '@/components/home/Reveal';
import Section from '@/components/home/Section';
import { SubPageShell } from '@/components/home/SubPage';
import { CONTACT } from '@/lib/bim';
import { FACTS } from '@/lib/content';
import { OG_IMAGES } from '@/lib/seo';

const TITLE = 'IDESIE Alumni: la red de antiguos alumnos';
const DESCRIPTION =
  'La comunidad de arquitectos e ingenieros formados en IDESIE desde 2011: ofertas de Talento IDESIE, encuentros, masterclasses y ventajas en nuevos programas.';

export const metadata: Metadata = {
  alternates: { canonical: '/alumni' },
  title: TITLE,
  description: DESCRIPTION,
  openGraph: { title: TITLE, description: DESCRIPTION, type: 'website', siteName: CONTACT.name, locale: 'es_ES', images: OG_IMAGES },
  twitter: { card: 'summary_large_image', images: ['/og-idesie.png'], title: TITLE, description: DESCRIPTION },
};

const STATS = [
  { value: String(FACTS.founded), label: 'formando talento BIM' },
  { value: '1.º', label: 'Máster BIM en España' },
  { value: '24', label: 'países con alumni IDESIE' },
];

const PILLARS = [
  { icon: Briefcase, title: 'Talento', text: 'Acceso preferente a ofertas de Talento IDESIE y a las empresas que confían en nuestros perfiles.' },
  { icon: Users, title: 'Comunidad', text: 'Conecta con compañeros, profesores y profesionales del sector en encuentros presenciales y online.' },
  { icon: GraduationCap, title: 'Aprendizaje continuo', text: 'Masterclasses, novedades en BIM e IA aplicada y condiciones especiales en nuevos programas.' },
  { icon: Star, title: 'Embajadores', text: 'Comparte tu experiencia, mentoriza a nuevos alumnos y da visibilidad a tu marca profesional.' },
];

const COMPANIES = [
  { name: 'Ferrovial', city: 'Madrid' },
  { name: 'Webuild', city: 'Noruega' },
  { name: 'AECOM', city: 'Madrid' },
  { name: 'Sir Robert McAlpine', city: 'Londres' },
];

const STORIES = [
  {
    name: 'Isabel Gutiérrez López',
    photo: '/img/alumni/isabel-gutierrez.webp',
    role: 'Ingeniera de Caminos, Canales y Puertos · Ferrovial Construction, Madrid',
    program: 'Máster BIM Full Time · Promoción 2015–2016',
  },
  {
    name: 'Daniel Criado Herranz',
    photo: '/img/alumni/daniel-criado.webp',
    role: 'Director de metodología BIM (España) · Turner & Townsend, Madrid',
    program: 'Máster Business and Building Engineering · Promoción 2013–2014',
  },
  {
    name: 'Javier López',
    photo: '/img/alumni/javier-lopez.webp',
    role: 'National Digital Development Lead · SES Engineering Services, Londres',
    program: 'Promoción 2014–2015',
  },
  {
    name: 'Alejandro Gozalo López',
    photo: '/img/alumni/alejandro-gozalo.webp',
    role: 'Digital Solutions Director · AtkinsRéalis, Emiratos Árabes Unidos',
    program: 'Máster Business and Building Engineering · Promoción 2013–2015',
  },
];

const BENEFITS = [
  { title: '25 % de descuento en nuevos programas', text: 'Másteres, perfiles profesionales y microcredenciales.' },
  { title: 'Bolsa de empleo Talento IDESIE', text: 'Ofertas de empresas colaboradoras antes que nadie.', href: '/alumni/bolsa-de-empleo', cta: 'Entrar en la bolsa de empleo' },
  { title: 'Masterclasses y sesiones técnicas', text: 'BIM, IA aplicada, Dynamo y Python con profesionales en activo.' },
  { title: 'Encuentros Alumni', text: 'Networking en Madrid y online con antiguos alumnos y empresas.' },
  { title: 'Mentoría a nuevas promociones', text: 'Devuelve a la comunidad lo que aprendiste.' },
];

const EVENTS = [
  { day: '28', month: 'Ene. 2027', title: 'Masterclass: Modelado con IA', detail: 'Online', mode: 'Online' },
  {
    day: '18',
    month: 'Feb. 2027',
    title: 'Visita a la obra del Hospital de Paliativos «La Laguna»',
    detail: 'Sanchinarro, Madrid · Plazas limitadas',
    mode: 'Presencial',
  },
  { day: '30', month: 'Sept. 2027', title: 'IDESIE Alumni Day 2027', detail: 'Madrid · Networking y charlas de alumni', mode: 'Presencial' },
];

const JOIN_HREF = `mailto:${CONTACT.email}?subject=${encodeURIComponent('Quiero unirme a la red IDESIE Alumni')}`;

export default function AlumniPage() {
  return (
    <SubPageShell>
      {/* Portada: foto de visita a obra a sangre, con el titular encima */}
      <section aria-labelledby="alumni-title" className="field-navy relative overflow-hidden isolate">
        <Image
          src="/img/alumni/visita-obra.webp"
          alt="Alumnos de IDESIE en una visita técnica a obra con Ferrovial"
          fill
          priority
          sizes="100vw"
          className="object-cover object-[60%_30%] -z-10"
        />
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgba(10,31,68,0.55)_0%,rgba(10,31,68,0.72)_55%,#0a1f44_100%)]" />
        <div className="max-w-6xl mx-auto px-4 md:px-6 pt-36 md:pt-48 pb-14 md:pb-20">
          <p className="text-xs font-semibold tracking-[0.28em] uppercase text-[var(--signal)]">IDESIE Alumni</p>
          <h1 id="alumni-title" className="font-kinetic font-bold text-[clamp(2.75rem,6.5vw,5.25rem)] leading-[1.02] tracking-[-0.02em] mt-5 max-w-5xl">
            Tu máster termina.
            <br />
            Tu red, no.
          </h1>
          <p className="text-lg md:text-xl text-[#dce8ff] leading-relaxed mt-6 max-w-2xl">
            La comunidad de arquitectos e ingenieros formados en IDESIE desde {FACTS.founded}. Profesionales que hoy lideran la transformación
            digital de la construcción en España y en el mundo.
          </p>
          <div className="flex flex-wrap gap-3 mt-9">
            <a href="#unete" className="btn btn-cta">
              Únete a la red Alumni
              <span className="btn-dot">
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </span>
            </a>
            <Link href="/alumni/bolsa-de-empleo" className="btn btn-ghost">
              <Briefcase className="w-4 h-4" aria-hidden="true" />
              Bolsa de empleo
            </Link>
            <a href="#programas" className="btn btn-ghost">
              Quiero ser alumno
            </a>
          </div>

          <dl className="grid grid-cols-3 gap-px bg-[#fff]/15 rounded-2xl overflow-hidden mt-14 md:mt-20">
            {STATS.map((s) => (
              <div key={s.label} className="bg-[#0a1f44]/85 backdrop-blur-sm p-5 md:p-7 flex flex-col-reverse">
                <dt className="text-sm text-[#c9d9f0] mt-1.5">{s.label}</dt>
                <dd className="font-kinetic font-bold text-3xl md:text-[2.75rem] leading-none">{s.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* Pilares */}
      <Section field="navy" labelledBy="red-title" className="!pt-10 md:!pt-16">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <Reveal className="max-w-2xl">
            <h2 id="red-title" className="font-kinetic font-bold text-3xl md:text-5xl leading-[1.1]">
              Más que una promoción: una red para toda tu carrera
            </h2>
          </Reveal>
          <Reveal delay={0.08} className="max-w-md">
            <p className="text-[#c9d9f0] text-base md:text-lg leading-relaxed">
              Al terminar tu programa no te despides de IDESIE. Pasas a formar parte de una comunidad que sigue aprendiendo, conectando y
              creciendo contigo.
            </p>
          </Reveal>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-12 md:mt-14">
          {PILLARS.map((p, i) => (
            <Reveal key={p.title} delay={i * 0.08} className="h-full">
              <div className="h-full rounded-2xl bg-[#123069] border border-[#fff]/10 p-7">
                <p.icon className="w-8 h-8 text-[var(--signal)]" strokeWidth={1.6} aria-hidden="true" />
                <h3 className="font-kinetic font-bold text-xl mt-6">{p.title}</h3>
                <p className="text-sm text-[#c9d9f0] leading-relaxed mt-3">{p.text}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </Section>

      {/* Dónde están hoy */}
      <Section field="tint" labelledBy="donde-title">
        <SectionHead eyebrow="Dónde están hoy" title={<span id="donde-title">Nuestros alumni construyen en las empresas que lideran el sector</span>} />
        <ul className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-12">
          {COMPANIES.map((c, i) => (
            <li key={c.name}>
              <Reveal delay={i * 0.06} className="ui-card h-full p-6 md:p-7">
                <p className="font-kinetic font-bold text-lg md:text-2xl leading-tight">{c.name}</p>
                <p className="text-sm text-white/60 mt-2">{c.city}</p>
              </Reveal>
            </li>
          ))}
        </ul>
      </Section>

      {/* Historias */}
      <Section field="white" labelledBy="historias-title">
        <SectionHead eyebrow="Historias Alumni" title={<span id="historias-title">De las aulas de IDESIE a obras en todo el mundo</span>} />
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5 mt-12">
          {STORIES.map((s, i) => (
            <Reveal key={s.name} delay={(i % 4) * 0.08} className="h-full">
              <article className="h-full rounded-2xl overflow-hidden bg-[#eef3fc] flex flex-col">
                <div className="relative aspect-[4/3] sm:aspect-square">
                  <Image src={s.photo} alt={s.name} fill sizes="(min-width: 1024px) 280px, (min-width: 640px) 50vw, 100vw" className="object-cover object-[50%_25%]" />
                </div>
                <div className="p-6 flex-1">
                  <h3 className="font-kinetic font-bold text-lg leading-snug">{s.name}</h3>
                  <p className="text-sm text-[#0d1522]/75 leading-relaxed mt-2">{s.role}</p>
                  <p className="text-xs font-semibold text-[#0052cc] mt-4">{s.program}</p>
                </div>
              </article>
            </Reveal>
          ))}
        </div>
      </Section>

      {/* Ventajas */}
      <Section field="navy" labelledBy="ventajas-title">
        <div className="grid lg:grid-cols-[1fr_1.15fr] gap-12 lg:gap-20">
          <Reveal>
            <p className="text-xs font-semibold tracking-[0.2em] uppercase text-[var(--signal)]">Ventajas de por vida</p>
            <h2 id="ventajas-title" className="font-kinetic font-bold text-3xl md:text-5xl leading-[1.12] mt-4">
              Ser alumni IDESIE tiene ventajas, hoy y dentro de diez años
            </h2>
            <p className="text-[#c9d9f0] text-base md:text-lg leading-relaxed mt-5">
              El sector cambia rápido. Te ayudamos a mantenerte al día y a dar el siguiente paso en tu carrera.
            </p>
          </Reveal>
          <ol className="divide-y divide-[#fff]/12 border-y border-[#fff]/12">
            {BENEFITS.map((b, i) => (
              <li key={b.title} className="flex gap-6 py-6">
                <span className="font-kinetic font-bold text-sm text-[var(--signal)] pt-1 tabular-nums" aria-hidden="true">
                  {String(i + 1).padStart(2, '0')}
                </span>
                <div>
                  <p className="font-kinetic font-semibold text-lg md:text-xl">{b.title}</p>
                  <p className="text-sm text-[#c9d9f0] mt-1.5">{b.text}</p>
                  {'href' in b && b.href && (
                    <Link href={b.href} className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#ffba08] mt-3 hover:gap-2.5 transition-all">
                      {b.cta} <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </Link>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </div>
      </Section>

      {/* Próximos encuentros */}
      <Section field="white" labelledBy="eventos-title">
        <SectionHead eyebrow="Agenda Alumni" title={<span id="eventos-title">Próximos encuentros</span>} />
        <ul className="mt-10 border-t border-[#0a1f44]/12">
          {EVENTS.map((e) => (
            <li key={e.title} className="grid grid-cols-[4.5rem_1fr] sm:grid-cols-[6rem_1fr_auto] items-center gap-x-6 gap-y-3 py-6 border-b border-[#0a1f44]/12">
              <p className="text-[#0a1f44]">
                <span className="block font-kinetic font-bold text-4xl leading-none">{e.day}</span>
                <span className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#0d1522]/60 mt-1.5">{e.month}</span>
              </p>
              <div>
                <p className="font-kinetic font-semibold text-lg md:text-xl leading-snug">{e.title}</p>
                <p className="text-sm text-[#0d1522]/70 mt-1">{e.detail}</p>
              </div>
              <span
                className={`col-start-2 sm:col-start-auto justify-self-start sm:justify-self-end rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                  e.mode === 'Online' ? 'bg-[#e9f0fc] text-[#0052cc]' : 'bg-[#ffba08] text-[#0a1f44]'
                }`}
              >
                {e.mode}
              </span>
            </li>
          ))}
        </ul>
      </Section>

      {/* Doble llamada a la acción */}
      <section aria-label="Únete" className="field-tint px-4 md:px-6 pb-20 md:pb-28">
        <div className="max-w-6xl mx-auto">
          <div className="grid md:grid-cols-2 gap-4">
            <Reveal id="unete" className="scroll-mt-28 h-full">
              <div className="field-navy h-full rounded-3xl p-8 md:p-12 flex flex-col">
                <p className="text-xs font-semibold tracking-[0.2em] uppercase text-[var(--signal)]">¿Eres alumni?</p>
                <h2 className="font-kinetic font-bold text-2xl md:text-4xl leading-[1.15] mt-4">Vuelve a casa. Únete a la red.</h2>
                <p className="text-[#c9d9f0] leading-relaxed mt-4 flex-1">
                  Actualiza tus datos y empieza a recibir ofertas, eventos y ventajas exclusivas.
                </p>
                <a href={JOIN_HREF} className="btn btn-cta self-start mt-8">
                  Registrarme como alumni
                  <span className="btn-dot">
                    <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                  </span>
                </a>
              </div>
            </Reveal>
            <Reveal id="programas" delay={0.08} className="scroll-mt-28 h-full">
              <div className="field-blue h-full rounded-3xl p-8 md:p-12 flex flex-col">
                <p className="text-xs font-semibold tracking-[0.2em] uppercase text-[#fff]/80">¿Aún no eres alumno?</p>
                <h2 className="font-kinetic font-bold text-2xl md:text-4xl leading-[1.15] mt-4">Tu nombre puede ser la próxima historia.</h2>
                <p className="text-[#fff]/85 leading-relaxed mt-4 flex-1">
                  Descubre los másteres y perfiles profesionales con los que nuestros alumni han impulsado su carrera.
                </p>
                <Link href="/masters" className="btn bg-[#fff] text-[#0a1f44] hover:bg-[#0a1f44] hover:text-[#fff] px-7 py-3 self-start mt-8">
                  Ver programas
                </Link>
              </div>
            </Reveal>
          </div>
          <Reveal className="mt-4">
            <div className="ui-card rounded-3xl px-8 py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <p className="text-[#0d1522]">
                <strong className="font-semibold">¿Buscas talento BIM?</strong> Encuentra a tu próximo fichaje entre nuestros alumni.
              </p>
              <Link href="/empresas" className="inline-flex items-center gap-2 font-semibold text-[#0052cc] hover:gap-3 transition-all shrink-0">
                Talento IDESIE para empresas <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            </div>
          </Reveal>
        </div>
      </section>
    </SubPageShell>
  );
}
