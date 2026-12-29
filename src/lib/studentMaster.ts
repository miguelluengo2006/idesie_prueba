/**
 * «Mi máster»: el catálogo del máster y de la modalidad del alumno, para su espacio.
 * Sale de los mismos textos que la web (landingCatalog y masters), sin cifras de sueldos ni de ingresos.
 */
import { CATALOG, type CatalogProgram } from '@/lib/landingCatalog';
import { CONTACT } from '@/lib/bim';
import { MASTERS } from '@/lib/masters';
import { GUIDE_BOOKS } from '@/lib/guides';
import type { ProgramId } from '@/lib/students';

export interface StudentMaster {
  name: string;
  mode: 'Presencial' | 'Online';
  lead: string;
  /** Cómo es la modalidad, dato a dato */
  facts: { label: string; value: string }[];
  modules: { title: string; tagline: string; points: string[]; ai?: string }[];
  timeline: CatalogProgram['timeline'];
  tools: CatalogProgram['tools'];
  certification: string;
  /** PDF para descargar: solo los que están terminados (sin fechas, precios ni fotos por rellenar) */
  files: { label: string; detail: string; href: string }[];
}

const CATALOG_PDF: Partial<Record<ProgramId, { href: string; mb: number }>> = {
  mbbe: { href: '/catalogs/catalogo_mbbe_2025.pdf', mb: 18 },
};

const MBBE_TIMELINE: CatalogProgram['timeline'] = {
  title: '16 meses',
  spans: [
    { months: 10, when: 'Meses 1 a 10', title: 'Trabajas y estudias', text: 'De lunes a viernes: de 10:00 a 14:00 en prácticas y de 16:00 a 20:00 en clase.', tone: 'main' },
    { months: 6, when: 'Meses 11 a 16', title: 'Prácticas a jornada completa', text: 'Seis meses de prácticas remuneradas, de lunes a viernes.', tone: 'second' },
  ],
  after: '',
};

export function studentMaster(id: ProgramId): StudentMaster {
  const m = MASTERS[id];
  const online = id === 'mbim-online';
  const cat = id === 'mbbe' ? null : CATALOG[online ? 'online' : 'presencial'];
  const pdf = CATALOG_PDF[id];
  const guide = GUIDE_BOOKS.find((g) => g.master === id);
  return {
    name: m.name.replace(/ Online$/, ''),
    mode: m.mode,
    lead: m.lead,
    facts: online
      ? [
          { label: 'Dónde', value: 'En el Campus Virtual, desde cualquier lugar' },
          { label: 'Duración', value: '12 meses' },
          { label: 'Dedicación', value: 'De 15 a 20 horas a la semana, a tu ritmo' },
          { label: 'Clases', value: 'Materiales siempre abiertos y sesiones en directo' },
          { label: 'Materiales', value: '18 meses de acceso desde que empiezas' },
        ]
      : [
          { label: 'Dónde', value: CONTACT.address },
          { label: 'Duración', value: '16 meses' },
          { label: 'Horario', value: `De lunes a viernes: prácticas de 10:00 a 14:00 y clase de 16:00 a ${id === 'mbbe' ? '20:00' : '20:30'}` },
          { label: 'Prácticas', value: 'Remuneradas, en empresas del sector' },
        ],
    modules: cat ? cat.floors : m.modules.map(({ title, tagline, points, ai }) => ({ title, tagline, points, ai })),
    timeline: cat ? cat.timeline : MBBE_TIMELINE,
    tools: cat ? cat.tools : [],
    certification: m.certification.text,
    files: [
      ...(pdf ? [{ label: 'Catálogo en PDF', detail: `${pdf.mb} MB`, href: pdf.href }] : []),
      ...(guide ? [{ label: 'Guías docentes de las asignaturas', detail: `PDF, ${guide.pages} páginas`, href: guide.href }] : []),
    ],
  };
}
