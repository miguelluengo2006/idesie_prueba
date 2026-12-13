import Link from 'next/link';
import { ArrowUpRight, Download, FileText, Mail, MapPin, Phone } from 'lucide-react';
import ConoceShell, { conoceMetadata } from '@/components/conoce/ConoceShell';
import { CONTACT, PROFILES, formatEuro } from '@/lib/bim';
import { TRANSPARENCY_DOCS } from '@/lib/conoce';
import { GUIDE_BOOKS } from '@/lib/guides';
import TeachingGuides from '@/components/home/TeachingGuides';

const PATH = '/conoce-idesie/transparencia';
const UPDATED = '27/11/2026';

export const metadata = conoceMetadata(
  PATH,
  'Portal de transparencia de IDESIE',
  'Información institucional, organizativa y para el alumnado de IDESIE Business School, S.L.: datos registrales, estatutos, órganos de gobierno, resultados y hoja de reclamaciones.',
);

const DOCS = [
  { href: TRANSPARENCY_DOCS.estatutos, title: 'Estatutos sociales', meta: 'PDF · 18 KB' },
  { href: TRANSPARENCY_DOCS.reclamaciones, title: 'Hoja de reclamaciones (Comunidad de Madrid)', meta: 'PDF · 810 KB' },
];

const INDEX = [
  { id: 'institucional', label: '1. Información institucional' },
  { id: 'organizativa', label: '2. Información organizativa' },
  { id: 'alumnado', label: '3. Información al alumnado' },
  { id: 'solicitud', label: '4. Solicitud de información' },
];

const IDENTITY: [string, React.ReactNode][] = [
  ['Denominación social', 'IDESIE Business School, Sociedad Limitada'],
  ['Nombre comercial', 'IDESIE Business & Tech School'],
  ['NIF', 'B86142510'],
  ['Domicilio social', 'Plaza Carlos Trías Bertrán 7, planta 0, oficina 2, 28020 Madrid'],
  ['Sede formativa', 'Calle San Aquilino 13, 28029 Madrid'],
  [
    'Constitución',
    'Escritura otorgada el 10 de febrero de 2011 ante el notario D. Gonzalo Sauca Polanco (n.º 569 de protocolo). Inicio de operaciones: 10/02/2011. Duración indefinida.',
  ],
  ['Inscripción registral', 'Registro Mercantil de Madrid, Tomo 28534, Libro 0, Folio 206, Sección 8.ª, Hoja M-513703, Inscripción 1.ª, de 22/02/2011'],
  ['Forma jurídica', 'Sociedad de responsabilidad limitada'],
  ['Capital social', '3.500 €, íntegramente desembolsado'],
  [
    'Objeto social',
    'La organización, gestión, promoción y coordinación de cursos de postgrado, masters y otros procesos conducentes a la obtención de doctorados y otras titulaciones; la gestión de los procedimientos académicos y administrativos de dichos títulos, su difusión nacional e internacional, el fomento de la formación y capacitación profesional y la facilitación de prácticas profesionales (artículo 2.º de los Estatutos).',
  ],
  [
    'Contacto',
    <>
      <a href={`mailto:${CONTACT.email}`} className="link-inline">{CONTACT.email}</a> · <a href={CONTACT.phoneHref} className="link-inline">{CONTACT.phone}</a>
    </>,
  ],
];

const ACTIVITIES: [string, string][] = [
  [
    'Formación de posgrado',
    'Másteres en metodología BIM en modalidad blended: 50 % presencial en Madrid, con casos reales y trabajo en equipo sobre modelos, y 50 % online, con software y contenidos a ritmo propio, incluida la IA aplicada al flujo BIM.',
  ],
  [
    'Microcredenciales y perfiles profesionales',
    'Itinerarios modulares que conducen a tres perfiles profesionales: BIM Design Manager (26 ECTS), BIM Construction Manager (23 ECTS) e Information Delivery Manager (13 ECTS).',
  ],
  ['Simulador profesional', 'Entorno en el que el alumnado desarrolla un encargo completo para un cliente real como proyecto fin de máster (16 ECTS).'],
  [
    'Formación para empresas',
    'Itinerarios in-company en cuatro fases (diagnóstico, definición de perfiles, impartición y medición), en la empresa, en las aulas de Madrid u online. Esta formación puede ser bonificada por las empresas a través de FUNDAE (Fundación Estatal para la Formación en el Empleo).',
  ],
  [
    'Consultoría BIM',
    'Diez servicios, entre ellos implantación de la norma ISO 19650, BIM Management Office, producción de modelos, auditoría, 4D/5D y automatización con IA.',
  ],
  ['Talento', 'Conexión de empresas con el alumnado a través de su participación como clientes en el simulador profesional.'],
];

const RESULTS: [string, string][] = [
  ['Alumnos formados', 'Más de 3.600'],
  ['Inserción laboral', '100 % (promoción de octubre de 2025)'],
  ['Continuidad tras las prácticas', 'El 100 % del alumnado sigue en la empresa de sus prácticas finales'],
  ['Destino profesional (promoción 2024)', '40 % ingenierías, 30 % consultoras, 20 % consultoras BIM, 10 % otros sectores'],
  ['Empresas colaboradoras', 'Unas 50'],
];

const LAWS = [
  { href: 'https://www.boe.es/buscar/act.php?id=BOE-A-2013-12887', label: 'Ley 19/2013, de 9 de diciembre, de transparencia, acceso a la información pública y buen gobierno' },
  { href: 'https://www.boe.es/buscar/act.php?id=BOE-A-2019-10102', label: 'Ley 10/2019, de 10 de abril, de Transparencia y de Participación de la Comunidad de Madrid' },
  { href: 'https://www.boe.es/buscar/act.php?id=BOE-A-2010-10544', label: 'Real Decreto Legislativo 1/2010, Texto refundido de la Ley de Sociedades de Capital' },
  {
    href: 'https://www.boe.es/buscar/act.php?id=BOE-A-2015-9734',
    label: 'Ley 30/2015, de 9 de septiembre, por la que se regula el Sistema de Formación Profesional para el empleo en el ámbito laboral',
  },
  { href: 'https://www.boe.es/buscar/act.php?id=BOE-A-2017-7769', label: 'Real Decreto 694/2017, de 3 de julio, por el que se desarrolla la Ley 30/2015' },
];

const CERT_PROFILES = PROFILES.filter((p) => p.certifiable);

function DataTable({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="mt-5 rounded-2xl bg-[#eef3fc] divide-y divide-[#0a1f44]/8 overflow-hidden">
      {rows.map(([k, v]) => (
        <div key={k} className="grid sm:grid-cols-[13rem_1fr] gap-x-6 gap-y-1 px-5 py-4">
          <dt className="text-sm font-semibold text-[#0a1f44]">{k}</dt>
          <dd className="text-sm text-[#0d1522]/80 leading-relaxed">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function H3({ children }: { children: React.ReactNode }) {
  return <h3 className="font-kinetic font-bold text-lg md:text-xl mt-12 first:mt-8">{children}</h3>;
}

function Block({ id, title, intro, children }: { id: string; title: string; intro: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-40 pt-12 first:pt-0 border-t border-[#0a1f44]/10 first:border-0 mt-14 first:mt-0">
      <h2 id={`${id}-title`} className="font-kinetic font-bold text-2xl md:text-4xl">{title}</h2>
      <p className="text-white/60 mt-3 leading-relaxed">{intro}</p>
      {children}
    </section>
  );
}

function DocLink({ href, title, meta }: { href: string; title: string; meta: string }) {
  return (
    <a
      href={href}
      download
      className="group flex items-center gap-3 rounded-xl bg-[#fff] ring-1 ring-[#0a1f44]/10 px-4 py-3 hover:ring-[#0063e6] transition-shadow"
    >
      <FileText className="w-5 h-5 shrink-0 text-[#0063e6]" aria-hidden="true" />
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-semibold text-[#0a1f44] leading-snug">{title}</span>
        <span className="block text-xs text-[#0d1522]/60 mt-0.5">{meta}</span>
      </span>
      <Download className="w-4 h-4 shrink-0 text-[#0d1522]/50 group-hover:text-[#0063e6] transition-colors" aria-hidden="true" />
    </a>
  );
}

export default function TransparenciaPage() {
  return (
    <ConoceShell
      current={PATH}
      title="Portal de transparencia"
      lead={
        <>
          <p>
            IDESIE Business School SL publica aquí la información institucional, organizativa y económica relativa a su actividad y a los
            fondos públicos que recibe, conforme a la Ley 19/2013, de transparencia, acceso a la información pública y buen gobierno, y a
            la Ley 10/2019, de Transparencia y de Participación de la Comunidad de Madrid.
          </p>
          <p className="text-sm mt-4">Última actualización: {UPDATED}</p>
        </>
      }
      cta={{
        title: '¿Necesitas más información?',
        text: 'Escríbenos o rellena el formulario de contacto y te respondemos lo antes posible.',
        href: '/contacto',
        label: 'Ir al formulario de contacto',
      }}
    >
      <div className="field-white px-4 md:px-6 py-14 md:py-20">
        <div className="max-w-6xl mx-auto grid lg:grid-cols-[15rem_1fr] gap-10 lg:gap-16">
          {/* Índice y descargas */}
          <aside className="lg:sticky lg:top-40 lg:self-start space-y-8">
            <nav aria-label="Índice del portal">
              <p className="text-xs font-semibold tracking-[0.2em] uppercase text-[var(--signal)]">Contenido</p>
              <ol className="mt-3 space-y-1 text-sm">
                {INDEX.map((s) => (
                  <li key={s.id}>
                    <a href={`#${s.id}`} className="block rounded-lg px-3 py-2 -mx-3 text-[#0d1522]/75 hover:bg-[#e9f0fc] hover:text-[#0a1f44]">
                      {s.label}
                    </a>
                  </li>
                ))}
              </ol>
            </nav>
            <div>
              <p className="text-xs font-semibold tracking-[0.2em] uppercase text-[var(--signal)]">Documentos</p>
              <div className="mt-3 space-y-2">
                {DOCS.map((d) => (
                  <DocLink key={d.href} {...d} />
                ))}
              </div>
            </div>
          </aside>

          <div className="min-w-0">
            <Block id="institucional" title="1. Información institucional" intro="Datos identificativos de la entidad, funciones que desarrolla y normativa que le es de aplicación.">
              <H3>Datos identificativos</H3>
              <DataTable rows={IDENTITY} />

              <H3>Quiénes somos</H3>
              <p className="text-[#0d1522]/80 leading-relaxed mt-4">
                IDESIE Business &amp; Tech School es una escuela de negocios y tecnología constituida en Madrid en 2011 y especializada en la
                formación de arquitectos e ingenieros del sector AEC (arquitectura, ingeniería y construcción). Desde entonces ha formado a
                más de 3.600 alumnos y colabora con unas 50 empresas del sector.
              </p>

              <H3>Funciones y áreas de actividad</H3>
              <DataTable rows={ACTIVITIES} />

              <H3>Certificación de la formación</H3>
              <p className="text-[#0d1522]/80 leading-relaxed mt-4">
                Los programas de posgrado (másteres) y las microcredenciales cuentan con certificación universitaria de UDIT, Universidad de
                Diseño, Innovación y Tecnología. La certificación profesional de los perfiles la emite AECOMI, entidad certificadora
                independiente, conforme a la norma ISO/IEC 17024. El certificado tiene una vigencia de tres años, es renovable y puede
                verificarse en el registro público de AECOMI.
              </p>

              <H3>Misión, visión y valores</H3>
              <p className="text-[#0d1522]/80 leading-relaxed mt-4">
                Se recogen en el apartado{' '}
                <Link href="/conoce-idesie/mision-vision-valores" className="link-inline">
                  Misión, visión y valores
                </Link>
                .
              </p>

              <H3>Resultados</H3>
              <DataTable rows={RESULTS} />

              <H3>Normativa aplicable</H3>
              <ul className="mt-4 space-y-2.5 text-sm text-[#0d1522]/80 leading-relaxed list-disc pl-5 marker:text-[#0063e6]">
                {LAWS.map((l) => (
                  <li key={l.href}>
                    <a href={l.href} target="_blank" rel="noopener noreferrer" className="link-inline">
                      {l.label}
                    </a>
                  </li>
                ))}
                <li>Norma UNE-EN ISO/IEC 17024, de requisitos para los organismos que certifican personas (aplicada por AECOMI en la certificación de perfiles)</li>
              </ul>

              <H3>Estatutos sociales</H3>
              <p className="text-[#0d1522]/80 leading-relaxed mt-4">
                Texto de los Estatutos sociales de IDESIE Business School, S.L. incorporados a la escritura de constitución.
              </p>
              <div className="mt-4 max-w-md">
                <DocLink href={TRANSPARENCY_DOCS.estatutos} title="Estatutos sociales de IDESIE Business School, S.L." meta="PDF · 18 KB" />
              </div>
            </Block>

            <Block id="organizativa" title="2. Información organizativa" intro="Estructura de la entidad, órganos de gobierno y responsables.">
              <H3>Órganos de gobierno y dirección</H3>
              <DataTable
                rows={[
                  [
                    'Presidente',
                    <>
                      <strong className="font-semibold text-[#0a1f44]">Marcos Luengo Sánchez</strong>. Especialista en sistemas MEP y metodología
                      BIM. Docente de BIM Design MEP en la escuela.
                    </>,
                  ],
                  [
                    'Director General',
                    <>
                      <strong className="font-semibold text-[#0a1f44]">Fernando Igual</strong>. Impulsor de metodologías innovadoras de aprendizaje
                      y de la transformación digital del sector AEC.
                    </>,
                  ],
                  [
                    'Órgano de administración',
                    'Administrador único: Marcos Luengo Sánchez. Nombrado por tiempo indefinido en la escritura de constitución (10/02/2011). El cargo no es retribuido (artículo 13.º de los Estatutos).',
                  ],
                ]}
              />

              <H3>Estructura organizativa</H3>
              <div className="mt-5 rounded-2xl bg-[#eef3fc] p-6 text-sm">
                <p className="font-kinetic font-bold text-[#0a1f44]">Presidencia</p>
                <div className="mt-3 ml-3 pl-5 border-l-2 border-[#0063e6]/30">
                  <p className="font-kinetic font-bold text-[#0a1f44]">Dirección General</p>
                  <ul className="mt-3 ml-3 pl-5 border-l-2 border-[#0063e6]/20 space-y-2 text-[#0d1522]/80">
                    <li>Área académica: programas, microcredenciales, simulador profesional y claustro</li>
                    <li>Área de empresas: formación in-company, talento y relación con empresas colaboradoras</li>
                    <li>Consultoría BIM</li>
                    <li>Administración, admisiones y atención al alumnado</li>
                  </ul>
                </div>
              </div>

              <H3>Claustro docente</H3>
              <p className="text-[#0d1522]/80 leading-relaxed mt-4">
                El claustro está formado por 28 profesionales en activo, procedentes de empresas como Hill International, ISG, L35
                Arquitectura, Sir Robert McAlpine, AECon, Ionetree y Valladares Ingeniería. Los perfiles completos pueden consultarse en la
                página de{' '}
                <Link href="/profesores" className="link-inline">
                  Profesores
                </Link>
                .
              </p>
            </Block>

            <Block
              id="alumnado"
              title="3. Información al alumnado"
              intro="Información para que futuros alumnos y empresas conozcan, antes de matricularse o contratar, las condiciones de la formación."
            >
              <div className="mt-8 overflow-x-auto rounded-2xl bg-[#eef3fc]">
                <table className="w-full min-w-[36rem] text-sm text-left">
                  <caption className="sr-only">Perfiles profesionales certificables: contenido, créditos, precio y experiencia recomendada</caption>
                  <thead className="text-[#0a1f44]">
                    <tr className="border-b border-[#0a1f44]/10">
                      <th scope="col" className="px-5 py-3.5 font-semibold">Programa</th>
                      <th scope="col" className="px-5 py-3.5 font-semibold">Contenido</th>
                      <th scope="col" className="px-5 py-3.5 font-semibold text-right">ECTS</th>
                      <th scope="col" className="px-5 py-3.5 font-semibold text-right">Precio</th>
                      <th scope="col" className="px-5 py-3.5 font-semibold">Experiencia recomendada</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#0a1f44]/8 text-[#0d1522]/80">
                    {CERT_PROFILES.map((p) => (
                      <tr key={p.code}>
                        <th scope="row" className="px-5 py-3.5 font-semibold text-[#0a1f44]">
                          <Link href={`/perfiles/${p.code.toLowerCase()}`} className="hover:text-[#0052cc]">
                            {p.name}
                          </Link>
                        </th>
                        <td className="px-5 py-3.5">{p.count} microcredenciales</td>
                        <td className="px-5 py-3.5 text-right tabular-nums">{p.ects}</td>
                        <td className="px-5 py-3.5 text-right tabular-nums font-semibold text-[#0a1f44]">{formatEuro(p.price)}</td>
                        <td className="px-5 py-3.5">{p.experience}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <ul className="mt-6 space-y-3 text-sm text-[#0d1522]/80 leading-relaxed list-disc pl-5 marker:text-[#0063e6]">
                <li>
                  Catálogo completo de másteres y microcredenciales:{' '}
                  <Link href="/masters" className="link-inline">idesie.com/masters</Link>
                </li>
                <li>
                  Condiciones de matrícula, pago, desistimiento y devolución:{' '}
                  <Link href="/terminos" className="link-inline">Términos y condiciones</Link>
                </li>
                <li>
                  Sistema de certificación y verificación de certificados:{' '}
                  <Link href="/certificacion" className="link-inline">idesie.com/certificacion</Link>
                </li>
              </ul>

              <H3>Guías docentes</H3>
              <p className="text-[#0d1522]/80 leading-relaxed mt-4">
                Temario, equipo docente, resultados de aprendizaje y sistema de evaluación de cada asignatura, reunidos en un único
                documento por máster.
              </p>
              <div className="mt-5 space-y-4">
                {GUIDE_BOOKS.map((b) => (
                  <div key={b.href}>
                    <p className="text-sm text-[#0d1522]/65 mb-2">
                      {b.program} · {b.modality} · {b.edition}
                    </p>
                    <TeachingGuides book={b} />
                  </div>
                ))}
              </div>

              <H3>Quejas y reclamaciones</H3>
              <p className="text-[#0d1522]/80 leading-relaxed mt-4">
                Existen hojas de reclamaciones a disposición del alumnado en la sede de Calle San Aquilino, 13, 28029 Madrid. También puede
                descargarse el modelo oficial de hoja de reclamaciones de la Comunidad de Madrid o dirigir la reclamación por escrito a{' '}
                <a href={`mailto:${CONTACT.email}`} className="link-inline">{CONTACT.email}</a>. Más información en el{' '}
                <a href="https://www.comunidad.madrid/consumo/presentar-reclamacion-consumo" target="_blank" rel="noopener noreferrer" className="link-inline">
                  Portal del Consumidor de la Comunidad de Madrid
                </a>
                .
              </p>
              <div className="mt-4 max-w-md">
                <DocLink href={TRANSPARENCY_DOCS.reclamaciones} title="Modelo oficial de hoja de reclamaciones de la Comunidad de Madrid" meta="PDF · 810 KB" />
              </div>
            </Block>

            <Block
              id="solicitud"
              title="4. Solicitud de información"
              intro="Si desea solicitar información adicional sobre los contenidos de este portal, puede dirigirse a IDESIE por cualquiera de estas vías:"
            >
              <ul className="grid sm:grid-cols-3 gap-3 mt-6">
                <li className="rounded-2xl bg-[#eef3fc] p-5">
                  <Mail className="w-5 h-5 text-[#0063e6]" aria-hidden="true" />
                  <p className="text-sm font-semibold text-[#0a1f44] mt-3">Correo electrónico</p>
                  <a href={`mailto:${CONTACT.email}`} className="link-inline text-sm">{CONTACT.email}</a>
                </li>
                <li className="rounded-2xl bg-[#eef3fc] p-5">
                  <Phone className="w-5 h-5 text-[#0063e6]" aria-hidden="true" />
                  <p className="text-sm font-semibold text-[#0a1f44] mt-3">Teléfono</p>
                  <a href={CONTACT.phoneHref} className="link-inline text-sm">{CONTACT.phone}</a>
                </li>
                <li className="rounded-2xl bg-[#eef3fc] p-5">
                  <MapPin className="w-5 h-5 text-[#0063e6]" aria-hidden="true" />
                  <p className="text-sm font-semibold text-[#0a1f44] mt-3">Dirección postal</p>
                  <p className="text-sm text-[#0d1522]/80">Calle San Aquilino, 13, 28029 Madrid</p>
                </li>
              </ul>
              <p className="text-xs text-[#0d1522]/60 mt-6">
                Los datos personales facilitados se tratarán conforme a la{' '}
                <Link href="/privacidad" className="link-inline">Política de privacidad</Link> de IDESIE.{' '}
                <Link href="/contacto" className="inline-flex items-center gap-1 link-inline">
                  Formulario de contacto <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                </Link>
              </p>
            </Block>
          </div>
        </div>
      </div>
    </ConoceShell>
  );
}
