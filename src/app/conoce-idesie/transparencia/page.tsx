import Link from 'next/link';
import { ArrowUpRight, Download, Mail, MapPin, Phone } from 'lucide-react';
import { SubPageShell } from '@/components/home/SubPage';
import { CONOCE_EYEBROW, ConoceHero, ConoceNav } from '@/components/home/Conoce';
import { CONOCE_BASE, conoceMetadata } from '@/lib/conoce';
import { CONTACT } from '@/lib/bim';

/**
 * Portal de transparencia. Contenido: documento «Portal de transparencia» facilitado por IDESIE (actualizado el 27/11/2026).
 * Al cambiar cualquier dato, actualiza también UPDATED.
 */
const UPDATED = '27/11/2026';

export const metadata = conoceMetadata(
  `${CONOCE_BASE}/transparencia`,
  'Portal de transparencia',
  'Portal de transparencia de IDESIE Business School SL: información institucional, organizativa y de interés para el alumnado.',
);

const DOCS = {
  estatutos: '/transparencia/estatutos-sociales-idesie.pdf',
  reclamaciones: '/transparencia/hoja-de-reclamaciones-comunidad-de-madrid.pdf',
};

const INDEX = [
  { id: 'institucional', label: '1. Información institucional' },
  { id: 'organizativa', label: '2. Información organizativa' },
  { id: 'alumnado', label: '3. Información al alumnado' },
  { id: 'solicitud', label: '4. Solicitud de información' },
];

const IDENTIFICATION: [string, React.ReactNode][] = [
  ['Denominación social', 'IDESIE Business School, Sociedad Limitada'],
  ['Nombre comercial', 'IDESIE Business & Tech School'],
  ['NIF', 'B86142510'],
  ['Domicilio social', 'Plaza Carlos Trías Bertrán 7, planta 0, oficina 2, 28020 Madrid'],
  ['Sede formativa', 'Calle San Aquilino 13, 28029 Madrid'],
  [
    'Constitución',
    'Escritura otorgada el 10 de febrero de 2011 ante el notario D. Gonzalo Sauca Polanco (n.º 569 de protocolo). Inicio de operaciones: 10/02/2011. Duración indefinida.',
  ],
  [
    'Inscripción registral',
    'Registro Mercantil de Madrid, Tomo 28534, Libro 0, Folio 206, Sección 8.ª, Hoja M-513703, Inscripción 1.ª, de 22/02/2011',
  ],
  ['Forma jurídica', 'Sociedad de responsabilidad limitada'],
  ['Capital social', '3.500 €, íntegramente desembolsado'],
  [
    'Objeto social',
    'La organización, gestión, promoción y coordinación de cursos de postgrado, masters y otros procesos conducentes a la obtención de doctorados y otras titulaciones; la gestión de los procedimientos académicos y administrativos de dichos títulos, su difusión nacional e internacional, el fomento de la formación y capacitación profesional y la facilitación de prácticas profesionales (artículo 2.º de los Estatutos).',
  ],
  [
    'Contacto',
    <>
      <a href={`mailto:${CONTACT.email}`}>{CONTACT.email}</a> · {CONTACT.phone}
    </>,
  ],
];

const FUNCTIONS: [string, React.ReactNode][] = [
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

const LAWS: { label: string; href?: string }[] = [
  {
    label: 'Ley 19/2013, de 9 de diciembre, de transparencia, acceso a la información pública y buen gobierno',
    href: 'https://www.boe.es/buscar/act.php?id=BOE-A-2013-12887',
  },
  {
    label: 'Ley 10/2019, de 10 de abril, de Transparencia y de Participación de la Comunidad de Madrid',
    href: 'https://www.boe.es/buscar/act.php?id=BOE-A-2019-10102',
  },
  {
    label: 'Real Decreto Legislativo 1/2010, Texto refundido de la Ley de Sociedades de Capital',
    href: 'https://www.boe.es/buscar/act.php?id=BOE-A-2010-10544',
  },
  {
    label: 'Ley 30/2015, de 9 de septiembre, por la que se regula el Sistema de Formación Profesional para el empleo en el ámbito laboral',
    href: 'https://www.boe.es/buscar/act.php?id=BOE-A-2015-9734',
  },
  {
    label: 'Real Decreto 694/2017, de 3 de julio, por el que se desarrolla la Ley 30/2015',
    href: 'https://www.boe.es/buscar/act.php?id=BOE-A-2017-7769',
  },
  { label: 'Norma UNE-EN ISO/IEC 17024, de requisitos para los organismos que certifican personas (aplicada por AECOMI en la certificación de perfiles)' },
];

const PROFILE_PRICES = [
  { name: 'BIM Design Manager', content: '14 microcredenciales', ects: 26, price: '2.496 €', exp: '3 años o más' },
  { name: 'BIM Construction Manager', content: '12 microcredenciales', ects: 23, price: '2.208 €', exp: '5 años o más' },
  { name: 'Information Delivery Manager', content: '6 microcredenciales', ects: 13, price: '1.248 €', exp: '3 años o más' },
];

const AREAS = [
  'Área académica: programas, microcredenciales, simulador profesional y claustro',
  'Área de empresas: formación in-company, talento y relación con empresas colaboradoras',
  'Consultoría BIM',
  'Administración, admisiones y atención al alumnado',
];

const h2 = 'font-kinetic font-bold text-2xl md:text-3xl leading-tight';
const h3 = 'font-kinetic font-semibold text-lg mt-10 mb-3';
const lead = 'text-white/60 mt-2 mb-2';
const link = 'underline underline-offset-4 decoration-[var(--signal)]/40 hover:decoration-[var(--signal)]';
const sectionCls = 'scroll-mt-28 pb-12 mb-12 border-b border-[#0a1f44]/10 last:border-0 last:mb-0';

function KeyValueTable({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <div className="ui-card overflow-hidden">
      <table className="w-full text-sm">
        <tbody>
          {rows.map(([k, v]) => (
            <tr key={k} className="border-b border-[#0a1f44]/8 last:border-0 align-top">
              <th scope="row" className="text-left font-medium text-white/60 p-4 w-[34%]">
                {k}
              </th>
              <td className={`p-4 leading-relaxed [&_a]:underline [&_a]:underline-offset-4`}>{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function TransparenciaPage() {
  return (
    <SubPageShell>
      <ConoceHero
        eyebrow={CONOCE_EYEBROW}
        title="Portal de transparencia"
        lead="IDESIE Business School SL publica aquí la información institucional, organizativa y económica relativa a su actividad y a los fondos públicos que recibe, conforme a la Ley 19/2013, de transparencia, acceso a la información pública y buen gobierno, y a la Ley 10/2019, de Transparencia y de Participación de la Comunidad de Madrid."
      >
        <p className="text-sm text-white/50 mt-6">Última actualización: {UPDATED}</p>
      </ConoceHero>
      <ConoceNav current="transparencia" />

      <div className="field-white px-4 md:px-6 py-14 md:py-20">
        <div className="max-w-6xl mx-auto grid lg:grid-cols-[240px_1fr] gap-10 lg:gap-14">
          <nav aria-label="Índice del portal" className="lg:sticky lg:top-28 self-start text-sm">
            <p className="font-semibold mb-3">Contenido</p>
            <ol className="border-l-2 border-[#0a1f44]/10">
              {INDEX.map((i) => (
                <li key={i.id}>
                  <a href={`#${i.id}`} className="block py-1.5 pl-4 text-white/60 hover:text-[#0a1f44]">
                    {i.label}
                  </a>
                </li>
              ))}
            </ol>
            <a
              href={DOCS.estatutos}
              target="_blank"
              rel="noopener"
              className="mt-6 inline-flex items-center gap-2 text-[var(--signal)] font-semibold"
            >
              <Download className="w-4 h-4" aria-hidden="true" /> Estatutos sociales (PDF)
            </a>
          </nav>

          <div className="min-w-0">
            {/* 1 */}
            <section id="institucional" aria-labelledby="institucional-title" className={sectionCls}>
              <h2 id="institucional-title" className={h2}>
                1. Información institucional
              </h2>
              <p className={lead}>Datos identificativos de la entidad, funciones que desarrolla y normativa que le es de aplicación.</p>

              <h3 className={h3}>Datos identificativos</h3>
              <KeyValueTable rows={IDENTIFICATION} />

              <h3 className={h3}>Quiénes somos</h3>
              <p className="leading-relaxed">
                IDESIE Business &amp; Tech School es una escuela de negocios y tecnología constituida en Madrid en 2011 y especializada en la
                formación de arquitectos e ingenieros del sector AEC (arquitectura, ingeniería y construcción). Desde entonces ha formado a
                más de 3.600 alumnos y colabora con unas 50 empresas del sector.
              </p>

              <h3 className={h3}>Funciones y áreas de actividad</h3>
              <KeyValueTable rows={FUNCTIONS} />

              <h3 className={h3}>Certificación de la formación</h3>
              <p className="leading-relaxed">
                Los programas de posgrado (másteres) y las microcredenciales cuentan con certificación universitaria de UDIT, Universidad de
                Diseño, Innovación y Tecnología. La certificación profesional de los perfiles la emite AECOMI, entidad certificadora
                independiente, conforme a la norma ISO/IEC 17024. El certificado tiene una vigencia de tres años, es renovable y puede
                verificarse en el registro público de AECOMI.
              </p>

              <h3 className={h3}>Misión, visión y valores</h3>
              <p className="leading-relaxed">
                Se recogen en el apartado{' '}
                <Link href={`${CONOCE_BASE}/mision-vision-valores`} className={link}>
                  Misión, visión y valores
                </Link>
                .
              </p>

              <h3 className={h3}>Resultados</h3>
              <KeyValueTable rows={RESULTS} />

              <h3 className={h3}>Normativa aplicable</h3>
              <ul className="space-y-2.5 text-sm leading-relaxed list-disc pl-5">
                {LAWS.map((l) => (
                  <li key={l.label}>
                    {l.href ? (
                      <a href={l.href} target="_blank" rel="noopener" className={link}>
                        {l.label}
                      </a>
                    ) : (
                      l.label
                    )}
                  </li>
                ))}
                <li>
                  <a href={DOCS.estatutos} target="_blank" rel="noopener" className={link}>
                    Estatutos sociales de IDESIE Business School, S.L. (PDF)
                  </a>
                </li>
              </ul>
            </section>

            {/* 2 */}
            <section id="organizativa" aria-labelledby="organizativa-title" className={sectionCls}>
              <h2 id="organizativa-title" className={h2}>
                2. Información organizativa
              </h2>
              <p className={lead}>Estructura de la entidad, órganos de gobierno y responsables.</p>

              <h3 className={h3}>Órganos de gobierno y dirección</h3>
              <div className="ui-card overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left border-b border-[#0a1f44]/10">
                      <th scope="col" className="p-4 font-semibold">Cargo</th>
                      <th scope="col" className="p-4 font-semibold">Nombre</th>
                      <th scope="col" className="p-4 font-semibold">Perfil y trayectoria</th>
                    </tr>
                  </thead>
                  <tbody className="align-top">
                    <tr className="border-b border-[#0a1f44]/8">
                      <td className="p-4">Presidente</td>
                      <td className="p-4 font-medium">Marcos Luengo Sánchez</td>
                      <td className="p-4 text-white/70">Especialista en sistemas MEP y metodología BIM. Docente de BIM Design MEP en la escuela.</td>
                    </tr>
                    <tr className="border-b border-[#0a1f44]/8">
                      <td className="p-4">Director General</td>
                      <td className="p-4 font-medium">Fernando Igual</td>
                      <td className="p-4 text-white/70">
                        Impulsor de metodologías innovadoras de aprendizaje y de la transformación digital del sector AEC.
                      </td>
                    </tr>
                    <tr>
                      <td className="p-4">Órgano de administración</td>
                      <td className="p-4 text-white/70" colSpan={2}>
                        Administrador único: Marcos Luengo Sánchez. Nombrado por tiempo indefinido en la escritura de constitución
                        (10/02/2011). El cargo no es retribuido (artículo 13.º de los Estatutos).
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <h3 className={h3}>Estructura organizativa</h3>
              <div className="ui-card p-6 text-sm">
                <p className="font-kinetic font-bold">Presidencia</p>
                <div className="ml-3 mt-3 pl-4 border-l-2 border-[var(--signal)]/30">
                  <p className="font-kinetic font-bold">Dirección General</p>
                  <ul className="mt-3 ml-3 pl-4 border-l-2 border-[#0a1f44]/10 space-y-2 text-white/70">
                    {AREAS.map((a) => (
                      <li key={a}>{a}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <h3 className={h3}>Claustro docente</h3>
              <p className="leading-relaxed">
                El claustro está formado por 28 profesionales en activo, procedentes de empresas como Hill International, ISG, L35
                Arquitectura, Sir Robert McAlpine, AECon, Ionetree y Valladares Ingeniería. Los perfiles completos pueden consultarse en la
                página de{' '}
                <Link href="/profesores" className={link}>
                  Profesores
                </Link>
                .
              </p>
            </section>

            {/* 3 */}
            <section id="alumnado" aria-labelledby="alumnado-title" className={sectionCls}>
              <h2 id="alumnado-title" className={h2}>
                3. Información al alumnado
              </h2>
              <p className={lead}>
                Información para que futuros alumnos y empresas conozcan, antes de matricularse o contratar, las condiciones de la formación.
              </p>
              <div className="ui-card overflow-x-auto mt-6">
                <table className="w-full text-sm min-w-[560px]">
                  <thead>
                    <tr className="text-left border-b border-[#0a1f44]/10">
                      {['Programa', 'Contenido', 'ECTS', 'Precio', 'Experiencia recomendada'].map((h) => (
                        <th key={h} scope="col" className="p-4 font-semibold">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {PROFILE_PRICES.map((p) => (
                      <tr key={p.name} className="border-b border-[#0a1f44]/8 last:border-0">
                        <td className="p-4 font-medium">{p.name}</td>
                        <td className="p-4 text-white/70">{p.content}</td>
                        <td className="p-4">{p.ects}</td>
                        <td className="p-4 font-kinetic font-bold">{p.price}</td>
                        <td className="p-4 text-white/70">{p.exp}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <ul className="mt-6 space-y-3 text-sm leading-relaxed list-disc pl-5">
                <li>
                  Catálogo completo de másteres y microcredenciales:{' '}
                  <Link href="/masters" className={link}>
                    idesie.com/masters
                  </Link>
                </li>
                <li>
                  Condiciones de matrícula, pago, desistimiento y devolución:{' '}
                  <Link href="/terminos" className={link}>
                    Términos y condiciones
                  </Link>
                </li>
                <li>
                  Sistema de certificación y verificación de certificados:{' '}
                  <Link href="/certificacion" className={link}>
                    idesie.com/certificacion
                  </Link>
                </li>
                <li>
                  Quejas y reclamaciones: existen hojas de reclamaciones a disposición del alumnado en la sede de Calle San Aquilino, 13,
                  28029 Madrid. También puede descargarse el{' '}
                  <a href={DOCS.reclamaciones} target="_blank" rel="noopener" className={link}>
                    modelo oficial de hoja de reclamaciones de la Comunidad de Madrid (PDF)
                  </a>{' '}
                  o dirigir la reclamación por escrito a{' '}
                  <a href={`mailto:${CONTACT.email}`} className={link}>
                    {CONTACT.email}
                  </a>
                  . Más información en el{' '}
                  <a href="https://www.comunidad.madrid/consumo/presentar-reclamacion-consumo" target="_blank" rel="noopener" className={link}>
                    Portal del Consumidor de la Comunidad de Madrid
                  </a>
                  .
                </li>
              </ul>
            </section>

            {/* 4 */}
            <section id="solicitud" aria-labelledby="solicitud-title" className={sectionCls}>
              <h2 id="solicitud-title" className={h2}>
                4. Solicitud de información
              </h2>
              <p className="leading-relaxed mt-2">
                Si desea solicitar información adicional sobre los contenidos de este portal, puede dirigirse a IDESIE por cualquiera de estas
                vías:
              </p>
              <ul className="mt-6 grid sm:grid-cols-3 gap-3 text-sm">
                <li className="ui-card p-5">
                  <Mail className="w-5 h-5 text-[var(--signal)]" aria-hidden="true" />
                  <p className="font-semibold mt-3">Correo electrónico</p>
                  <a href={`mailto:${CONTACT.email}`} className={`${link} mt-1 inline-block`}>
                    {CONTACT.email}
                  </a>
                </li>
                <li className="ui-card p-5">
                  <Phone className="w-5 h-5 text-[var(--signal)]" aria-hidden="true" />
                  <p className="font-semibold mt-3">Teléfono</p>
                  <a href={CONTACT.phoneHref} className={`${link} mt-1 inline-block`}>
                    {CONTACT.phone}
                  </a>
                </li>
                <li className="ui-card p-5">
                  <MapPin className="w-5 h-5 text-[var(--signal)]" aria-hidden="true" />
                  <p className="font-semibold mt-3">Dirección postal</p>
                  <p className="mt-1 text-white/70">Calle San Aquilino, 13, 28029 Madrid</p>
                </li>
              </ul>
              <Link href="/contacto" className="btn btn-cta mt-8 inline-flex">
                Ir al formulario de contacto
                <span className="btn-dot">
                  <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                </span>
              </Link>
              <p className="text-sm text-white/60 mt-6">
                Los datos personales facilitados se tratarán conforme a la{' '}
                <Link href="/privacidad" className={link}>
                  Política de privacidad
                </Link>{' '}
                de IDESIE.
              </p>
            </section>
          </div>
        </div>
      </div>
    </SubPageShell>
  );
}
