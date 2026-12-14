/**
 * Guías docentes: un único PDF por máster (el que entrega IDESIE: portada y todas las guías de sus asignaturas),
 * en /public/guias-docentes. Se muestra en la página del máster y en el portal de transparencia.
 * Para una convocatoria nueva: genera el PDF unificado, cámbialo aquí (href, páginas, tamaño) y revisa el índice.
 */
export interface GuideSubject {
  code: string;
  title: string;
  ects: number;
  /** Página del PDF unificado donde empieza su guía (se abre con #page=N) */
  page: number;
}

export interface GuideBook {
  master: 'mbim' | 'mbbe' | 'mbim-online';
  program: string;
  modality: string;
  edition: string;
  href: string;
  pages: number;
  sizeKb: number;
  modules: { code: string; name: string; subjects: GuideSubject[] }[];
}

export const GUIDE_BOOKS: GuideBook[] = [
  {
    master: 'mbim',
    program: 'Máster BIM',
    modality: 'Presencial · Madrid',
    edition: 'Convocatoria n.º 18 · Curso 2026/2027',
    href: '/guias-docentes/guias-docentes-master-bim-2026-2027.pdf',
    pages: 62,
    sizeKb: 1225,
    modules: [
      { code: '01', name: 'Fundamentos BIM', subjects: [
        { code: 'MOD0101', title: 'Fundamentos BIM', ects: 2, page: 2 },
        { code: 'MOD0102', title: 'Protocolos y Estándares', ects: 3, page: 4 },
        { code: 'MOD0103', title: 'CDE ISO 19650 con Autodesk Forma', ects: 2, page: 6 },
      ] },
      { code: '02', name: 'BIM Design', subjects: [
        { code: 'MOD0201', title: 'REVIT Arquitectura y Estructuras', ects: 3, page: 9 },
        { code: 'MOD0202', title: 'REVIT MEP', ects: 3, page: 15 },
        { code: 'MOD0203', title: 'Coordinación BIM ISO 19650 con Navisworks', ects: 2, page: 17 },
        { code: 'MOD0204', title: 'Mediciones y Presupuestos', ects: 2, page: 21 },
        { code: 'MOD0205', title: 'Procesos de Diseño', ects: 3, page: 23 },
      ] },
      { code: '03', name: 'BIM Construction', subjects: [
        { code: 'MOD0301', title: 'BIM aplicado a la fase de construcción', ects: 3, page: 25 },
        { code: 'MOD0302', title: 'Planificación y control de ejecución BIM 4D con SYNCHRO', ects: 2, page: 27 },
      ] },
      { code: '04', name: 'BIM Civil', subjects: [
        { code: 'MOD0401', title: 'Gestión de proyectos de infraestructuras con BIM', ects: 1, page: 30 },
        { code: 'MOD0402', title: 'Civil 3D', ects: 1, page: 32 },
        { code: 'MOD0403', title: 'InfraWorks', ects: 1, page: 35 },
      ] },
      { code: '05', name: 'BIM Project Management', subjects: [
        { code: 'MOD0501', title: 'Plan de Gerencia de Proyectos BIM', ects: 3, page: 37 },
        { code: 'MOD0502', title: 'Planificación del Proyecto', ects: 3, page: 40 },
        { code: 'MOD0503', title: 'Gestión de Costes', ects: 3, page: 42 },
      ] },
      { code: '06', name: 'BIM Facility Management', subjects: [
        { code: 'MOD0601', title: 'Facility Management y BIM', ects: 2, page: 44 },
      ] },
      { code: '07', name: 'Talent', subjects: [
        { code: 'MOD0701', title: 'Management Skills', ects: 3, page: 46 },
        { code: 'MOD0702', title: 'Estrategia', ects: 3, page: 49 },
      ] },
      { code: '08', name: 'Innovation', subjects: [
        { code: 'MOD0801', title: 'Power BI', ects: 1, page: 51 },
        { code: 'MOD0802', title: 'Gestión de Bases de Datos', ects: 1, page: 53 },
        { code: 'MOD0803', title: 'Dynamo', ects: 2, page: 55 },
        { code: 'MOD0804', title: 'Innovación BIM', ects: 3, page: 57 },
      ] },
      { code: '09', name: 'Trabajo Fin de Máster', subjects: [
        { code: 'MOD0901', title: 'Trabajo Fin de Máster', ects: 9, page: 59 },
      ] },
    ],
  },
];

export const guideBookForMaster = (slug: string) => GUIDE_BOOKS.find((b) => b.master === slug);

export const subjectCount = (b: GuideBook) => b.modules.reduce((n, m) => n + m.subjects.length, 0);

/** «1,1 MB» o «850 KB» */
export const formatSize = (kb: number) => (kb >= 1024 ? `${(kb / 1024).toFixed(1).replace('.', ',')} MB` : `${kb} KB`);
