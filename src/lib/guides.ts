/**
 * Guías docentes publicadas (PDF en /public/guias-docentes). Para añadir una: copia el PDF a esa carpeta y
 * añade su ficha aquí; aparece sola en la página de su máster (si `master` coincide) y en el portal de transparencia.
 */
export interface TeachingGuide {
  code: string;
  title: string;
  /** Programa tal y como figura en la guía */
  program: string;
  /** Slug del máster de la web donde se muestra (si el programa tiene página) */
  master?: 'mbim' | 'mbbe' | 'mbim-online';
  ects: number;
  character: string;
  hours: string;
  href: string;
  sizeKb: number;
}

export const GUIDES_EDITION = 'Convocatoria n.º 18 · Curso 2026/2027';

export const TEACHING_GUIDES: TeachingGuide[] = [
  {
    code: 'MOD0301',
    title: 'BIM aplicado a la fase de construcción',
    program: 'Máster BIM',
    master: 'mbim',
    ects: 3,
    character: 'Obligatoria',
    hours: '75 h · 30 presenciales',
    href: '/guias-docentes/mod0301-bim-aplicado-a-la-construccion.pdf',
    sizeKb: 77,
  },
  {
    code: 'MOD0302',
    title: 'Planificación y control de ejecución BIM 4D con SYNCHRO',
    program: 'Máster BIM',
    master: 'mbim',
    ects: 2,
    character: 'Obligatoria',
    hours: '50 h · 20 presenciales',
    href: '/guias-docentes/mod0302-planificacion-4d-synchro.pdf',
    sizeKb: 94,
  },
  {
    code: 'MOD0901',
    title: 'Trabajo Fin de Máster',
    program: 'Máster BIM',
    master: 'mbim',
    ects: 9,
    character: 'Obligatoria',
    hours: '225 h · 90 presenciales',
    href: '/guias-docentes/mod0901-trabajo-fin-de-master.pdf',
    sizeKb: 99,
  },
  {
    code: 'MOD0501',
    title: 'Plan de Gerencia de Proyectos BIM',
    program: 'Máster en Project Management',
    ects: 3,
    character: 'Obligatoria (troncal)',
    hours: '75 h · 30 presenciales',
    href: '/guias-docentes/mod0501-plan-de-gerencia-de-proyectos-bim.pdf',
    sizeKb: 102,
  },
];

export const guidesForMaster = (slug: string) => TEACHING_GUIDES.filter((g) => g.master === slug);

/** Guías agrupadas por programa, en el orden en que aparecen arriba. */
export function guidesByProgram(): { program: string; guides: TeachingGuide[] }[] {
  const groups = new Map<string, TeachingGuide[]>();
  for (const g of TEACHING_GUIDES) groups.set(g.program, [...(groups.get(g.program) ?? []), g]);
  return [...groups].map(([program, guides]) => ({ program, guides }));
}
