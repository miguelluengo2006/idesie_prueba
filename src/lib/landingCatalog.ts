/**
 * Contenido de los catálogos del Máster BIM (presencial 2026-27 y online) para la landing.
 * Si cambia un catálogo, se cambia aquí. A propósito NO se incluyen el precio, la cifra de ingresos de las prácticas
 * ni la fecha de inicio: no están aprobados para la landing o vienen sin rellenar en el catálogo.
 */
import { MASTERS } from '@/lib/masters';

export interface CatalogFloor { title: string; tagline: string; points: string[]; ai?: string }
export interface CatalogSpan { months: number; when: string; title: string; text: string; tone: 'main' | 'second' }
export interface CatalogProgram {
  floors: CatalogFloor[];
  intro: string;
  timeline: { title: string; spans: CatalogSpan[]; after: string };
  tools: { group: string; items: string[] }[];
}

const aiOf = (title: string) => MASTERS.mbim.modules.find((m) => m.title === title)?.ai;

const FUNDAMENTOS = { title: 'Fundamentos BIM', tagline: 'La base metodológica para trabajar en entorno BIM.' };
const DESIGN = {
  title: 'BIM Design',
  tagline: 'Módulo intensivo para dominar el diseño digital.',
  points: ['Modelado de arquitectura y estructuras con Revit', 'Modelado de instalaciones (MEP)', 'Coordinación multidisciplinar con Navisworks', 'Mediciones y presupuestos automatizados', 'Flujos de diseño colaborativo'],
};
const CONSTRUCTION = {
  title: 'BIM Construction',
  tagline: 'BIM en la fase de obra para una gestión optimizada.',
  points: ['Planificación y control de ejecución con modelos 4D/5D', 'Optimización de recursos, tiempos y costes', 'Coordinación digital en obra'],
};
const CIVIL = {
  title: 'BIM Civil',
  tagline: 'Proyectos de infraestructuras con herramientas especializadas.',
  points: ['Civil 3D e InfraWorks', 'Diseño y modelado de carreteras y puentes', 'Entornos urbanos complejos'],
};
const FACILITY = {
  title: 'BIM Facility Management',
  tagline: 'BIM en la explotación del edificio durante toda su vida útil.',
  points: ['Mantenimiento preventivo y predictivo', 'Explotación de modelos digitales en tiempo real'],
};
const PM = {
  title: 'BIM Project Management',
  tagline: 'Gestión integral de proyectos BIM.',
  points: ['Planes de gerencia y planificación de recursos', 'Cronogramas', 'Control de costes y contratos (5D)'],
};
const TALENT = { title: 'Talent', tagline: 'Habilidades directivas para liderar equipos BIM.' };

export const CATALOG: Record<'presencial' | 'online', CatalogProgram> = {
  presencial: {
    intro: 'Diez módulos, uno por planta. El primero es de IA y la IA sigue en todos los demás.',
    floors: [
      {
        title: 'IA para arquitectos e ingenieros',
        tagline: 'Desde el prompt bien escrito hasta agentes que trabajan dentro de Revit. No necesitas saber de IA.',
        points: ['Introducción a la IA generativa', 'Prompting profesional y asistentes documentales', 'Imagen y vídeo con IA', 'IA en Revit: agentes y copilotos'],
      },
      { ...FUNDAMENTOS, points: ['Fundamentos de la metodología BIM', 'Trabajo colaborativo en entornos de datos comunes (CDE)', 'Protocolos y estándares internacionales (ISO 19650)'], ai: aiOf('Fundamentos BIM') },
      { ...DESIGN, ai: aiOf('BIM Design') },
      { ...CONSTRUCTION, ai: 'IA para generar escenarios de planificación y detectar desviaciones durante la obra.' },
      { ...CIVIL, ai: aiOf('BIM Civil') },
      { ...FACILITY, ai: aiOf('BIM Facility Management') },
      { ...PM, ai: aiOf('BIM Project Management') },
      { ...TALENT, points: ['Comunicación en entornos multidisciplinares', 'Gestión de equipos y resolución de conflictos', 'Estrategia y toma de decisiones', 'Liderazgo en la transformación digital'] },
      { title: 'Innovation', tagline: 'Las herramientas que están transformando el sector.', points: ['Análisis de datos con Power BI', 'IA y machine learning en procesos BIM', 'Automatización con Dynamo y Python'] },
      { title: 'Proyecto Fin de Máster', tagline: 'Un proyecto BIM completo en el que aplicas todo lo aprendido.', points: ['Modelado integral de un proyecto real', 'Coordinación multidisciplinar', 'Planificación y control de costes', 'Presentación y defensa ante un tribunal profesional'] },
    ],
    timeline: {
      title: '16 meses',
      spans: [
        { months: 10, when: 'Meses 1 a 10', title: 'Trabajas y estudias', text: 'De lunes a viernes: de 10:00 a 14:00 en una empresa del sector y de 16:00 a 20:30 en clase.', tone: 'main' },
        { months: 6, when: 'Meses 11 a 16', title: 'Prácticas a jornada completa', text: 'Seis meses de prácticas remuneradas, ampliables.', tone: 'second' },
      ],
      after: 'Al terminar, muchos alumnos se incorporan a la empresa en la que hicieron las prácticas.',
    },
    tools: [
      { group: 'BIM y obra', items: ['Revit', 'Navisworks', 'Civil 3D', 'InfraWorks', 'Autodesk Forma'] },
      { group: 'IA de texto y agentes', items: ['Claude', 'ChatGPT', 'Gemini', 'Revit + MCP'] },
      { group: 'Imagen y vídeo con IA', items: ['Midjourney', 'Veras', 'Krea', 'Nano Banana'] },
      { group: 'Datos y automatización', items: ['Power BI', 'Dynamo', 'Python'] },
    ],
  },
  online: {
    intro: 'Nueve módulos, uno por planta, a tu ritmo y con sesiones en directo. La IA tiene su propia planta: Innovation.',
    floors: [
      { ...FUNDAMENTOS, points: ['Fundamentos de la metodología BIM', 'Trabajo colaborativo en entornos de datos comunes (CDE)', 'Estándares internacionales (ISO 19650)'] },
      DESIGN, CONSTRUCTION, CIVIL, FACILITY, PM,
      { ...TALENT, points: ['Comunicación en entornos multidisciplinares', 'Gestión de equipos y resolución de conflictos', 'Liderazgo en la transformación digital'] },
      {
        title: 'Innovation',
        tagline: 'IA aplicada a BIM, datos y automatización.',
        points: ['Prompting profesional con Claude, ChatGPT y Gemini', 'IA con Revit: agentes y copilotos (MCP)', 'Generación de imagen y vídeo con IA', 'IA y machine learning aplicados a BIM', 'Análisis de datos con Power BI', 'Automatización con Dynamo y Python', 'Revisión y validación de resultados generados', 'Confidencialidad y protección de datos (ISO 19650)'],
      },
      { title: 'Proyecto Fin de Máster', tagline: 'Un proyecto BIM completo donde aplicas todo lo aprendido.', points: ['Modelado integral de un proyecto', 'Coordinación multidisciplinar', 'Planificación y control de costes', 'Defensa ante un tribunal'] },
    ],
    timeline: {
      title: '12 meses, y 18 de acceso',
      spans: [
        { months: 12, when: 'Meses 1 a 12', title: 'El programa completo', text: 'De 15 a 20 horas a la semana, cuando tú puedas, con sesiones en directo y un tutor.', tone: 'main' },
        { months: 6, when: 'Meses 13 a 18', title: 'Repasas a tu ritmo', text: 'Sigues entrando a todos los materiales en el Campus Virtual.', tone: 'second' },
      ],
      after: 'Al terminar tienes acceso completo a la bolsa de empleo de IDESIE y a su red de empresas.',
    },
    tools: [
      { group: 'BIM y obra', items: ['Revit', 'Navisworks', 'Civil 3D', 'InfraWorks'] },
      { group: 'IA de texto y agentes', items: ['Claude', 'ChatGPT', 'Gemini', 'Perplexity', 'Revit + MCP'] },
      { group: 'Imagen y vídeo con IA', items: ['Midjourney', 'Nano Banana', 'GPT Image', 'Flux', 'Veo', 'Kling', 'Runway'] },
      { group: 'Datos, automatización y desarrollo', items: ['Power BI', 'Dynamo', 'Python', 'n8n', 'Lovable', 'Bolt', 'v0', 'Replit'] },
    ],
  },
};

/** Módulo 01 del presencial: 8 sesiones de 4,5 h (3 ECTS). */
export const AI_BLOCKS = [
  { sessions: 1, title: 'Introducción a la IA', points: ['Cómo funcionan los modelos de texto, imagen y vídeo', 'Empleo, sesgo, privacidad y sostenibilidad', 'Mapa de herramientas BIM con IA'] },
  { sessions: 2, title: 'Prompting y asistentes', points: ['Claude, ChatGPT y Gemini comparados para el sector', 'Rol, objetivo, contexto y formato', 'Asistentes que consultan el CTE, ordenanzas y memorias'] },
  { sessions: 2, title: 'Imagen y vídeo', points: ['Del croquis o el modelo de Revit a imagen fotorrealista', 'Edición con Midjourney, Veras, Krea y Nano Banana', 'Vídeo arquitectónico a partir de un render'] },
  { sessions: 3, title: 'IA dentro de Revit', points: ['Claude conectado a Revit mediante MCP', 'Autodesk Forma y Autodesk Assistant', 'Agentes en Revit: Adarcus, Pele AI, WiseBIM y Glyph'] },
];

/** Salario bruto anual orientativo, en miles de euros. */
export const CATALOG_ROLES = [
  { role: 'BIM Modeler', focus: 'Modelado y producción', min: 28, max: 35 },
  { role: 'Especialista MEP', focus: 'Instalaciones', min: 32, max: 42 },
  { role: 'BIM Coordinator', focus: 'Coordinación multidisciplinar', min: 35, max: 45 },
  { role: 'Project Manager Junior', focus: 'Gestión de proyectos', min: 35, max: 50 },
];
