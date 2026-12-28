/**
 * Inscripción guiada de la landing: pregunta, recomienda modalidad con sus motivos y termina distinto en cada una.
 * Son reglas fijas y explicables (no IA). Puro: lo usan el formulario y la API, que solo acepta respuestas de esta lista.
 */
import { TIMELINE_OPTIONS } from '@/lib/booking';

export type EnrollProgram = 'presencial' | 'online';
export type QuizKey = 'goal' | 'madrid' | 'time' | 'studies' | 'timeline';
export type Quiz = Partial<Record<QuizKey, string>>;
export interface Question { title: string; hint: string; label: string; options: string[] }

export const KEEP_JOB = 'Crecer sin dejar mi trabajo';
export const FIRST_JOB = 'Empezar a trabajar en el sector';
export const CANT_MOVE = 'No, tiene que ser desde donde estoy';
export const PART_TIME = 'Solo unas horas a la semana';
export const NO_DEGREE = 'Sin titulación universitaria';
export const EXPLORING = TIMELINE_OPTIONS[2];

export const QUESTIONS: Record<QuizKey, Question> = {
  goal: { title: '¿Qué buscas con el máster?', hint: 'Con esto empezamos a ver qué modalidad te encaja.', label: 'Busca', options: [FIRST_JOB, KEEP_JOB, 'Cambiar de sector', 'Todavía no lo tengo claro'] },
  madrid: { title: '¿Podrías vivir en Madrid 16 meses?', hint: 'Es lo que dura el presencial. Si vienes de fuera de la UE, te ayudamos con el visado.', label: 'Madrid', options: ['Ya vivo en Madrid', 'Sí, me mudaría', 'Tendría que verlo', CANT_MOVE] },
  time: { title: '¿Cuánto tiempo puedes dedicarle?', hint: 'El presencial ocupa mañana y tarde: trabajas en una empresa y después vas a clase.', label: 'Tiempo', options: ['El día entero, de lunes a viernes', PART_TIME] },
  studies: { title: '¿Qué has estudiado?', hint: 'El presencial pide titulación en arquitectura, ingeniería o equivalente.', label: 'Estudios', options: ['Arquitectura o ingeniería', 'Otra titulación universitaria', 'Todavía estoy estudiando', NO_DEGREE] },
  timeline: { title: '¿Cuándo quieres empezar?', hint: 'Así te enseñamos lo que te sirve ahora.', label: 'Empezar', options: TIMELINE_OPTIONS },
};
const KEYS = Object.keys(QUESTIONS) as QuizKey[];

export const programFromInterest = (interest: string): EnrollProgram => (/online/i.test(interest) ? 'online' : 'presencial');

/** Lo que falta saber de cada modalidad una vez elegida. */
export const lastQuestion = (p: EnrollProgram): QuizKey => (p === 'online' ? 'timeline' : 'studies');

/** Preguntas para decidir. Se corta en cuanto está claro: lo que ya no cambia la recomendación no se pregunta. */
export function guideQuestions(quiz: Quiz): QuizKey[] {
  if (quiz.goal === KEEP_JOB) return ['goal'];
  return quiz.madrid === CANT_MOVE ? ['goal', 'madrid'] : ['goal', 'madrid', 'time'];
}

export interface Fit { program: EnrollProgram; presencial: number; online: number; reasons: string[]; note: string | null }

/** Cuánto encaja cada modalidad (0 a 6) y por qué. El presencial queda descartado si no puede venir o no tiene el día libre. */
export function recommend(quiz: Quiz): Fit {
  let p = 0;
  let o = 0;
  const why: Record<EnrollProgram, string[]> = { presencial: [], online: [] };
  if (quiz.goal === FIRST_JOB) { p += 2; why.presencial.push('Buscas empezar a trabajar: tienes trabajo remunerado en una empresa del sector desde el primer mes.'); }
  if (quiz.goal === KEEP_JOB) { o += 4; why.online.push('Quieres seguir en tu trabajo: lo organizas a tu ritmo, sin horario fijo.'); }
  if (quiz.goal === 'Cambiar de sector') { p += 1; why.presencial.push('Quieres cambiar de sector: ganas experiencia real mientras estudias, no al terminar.'); }
  if (quiz.madrid === 'Ya vivo en Madrid') { p += 2; why.presencial.push('Ya vives en Madrid, donde se da el máster.'); }
  if (quiz.madrid === 'Sí, me mudaría') { p += 2; why.presencial.push('Puedes mudarte a Madrid los 16 meses que dura.'); }
  if (quiz.madrid === 'Tendría que verlo') o += 1;
  if (quiz.madrid === CANT_MOVE) { o += 4; why.online.push('No puedes venir a Madrid: lo haces entero desde donde estés.'); }
  if (quiz.time === 'El día entero, de lunes a viernes') { p += 2; why.presencial.push('Tienes el día libre para trabajar por la mañana y estudiar por la tarde.'); }
  if (quiz.time === PART_TIME) { o += 4; why.online.push('Tienes unas horas a la semana: el online pide entre 15 y 20.'); }
  const blocked = quiz.goal === KEEP_JOB || quiz.madrid === CANT_MOVE || quiz.time === PART_TIME;
  if (blocked) p = 0;
  const program: EnrollProgram = blocked || o > p ? 'online' : 'presencial';
  // Lo que no va a encontrar en la opción recomendada se dice, no se esconde
  const note = program === 'online' && quiz.goal !== KEEP_JOB
    ? 'El online no incluye trabajo remunerado durante el programa. Al terminar tienes la bolsa de empleo de IDESIE.'
    : program === 'presencial' && quiz.madrid === 'Tendría que verlo'
      ? 'Lo de vivir en Madrid lo puedes ver con admisiones antes de decidir.'
      : null;
  return { program, presencial: Math.min(p, 6), online: Math.min(o, 6), reasons: why[program], note };
}

/** Solo preguntas y respuestas de la lista. */
export function sanitizeQuiz(input: unknown): Quiz {
  const src = input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
  const out: Quiz = {};
  for (const k of KEYS) {
    const v = src[k];
    if (typeof v === 'string' && QUESTIONS[k].options.includes(v)) out[k] = v;
  }
  return out;
}

/** «Busca: … · Madrid: …», para el CRM, el email y Telegram. Avisa si ha elegido una modalidad distinta de la recomendada. */
export function quizSummary(program: EnrollProgram, quiz: Quiz): string {
  const parts = KEYS.filter((k) => quiz[k]).map((k) => `${QUESTIONS[k].label}: ${quiz[k]}`);
  if (quiz.goal) {
    const best = recommend(quiz).program;
    if (best !== program) parts.push(`Le encajaba más el ${best}, ha preferido el ${program}`);
  }
  return parts.join(' · ');
}

/**
 * Todos terminan eligiendo su llamada; cambia lo que se le cuenta al lado:
 *  - call: presencial que encaja
 *  - degree: el presencial pide titulación, se ve en la llamada
 *  - buy: online, con el precio a mano por si quiere reservar ya
 *  - explore: aún está mirando, con el programa a mano
 */
export function outcomeFor(program: EnrollProgram, quiz: Quiz): 'call' | 'degree' | 'buy' | 'explore' {
  if (program === 'online') return quiz.timeline === EXPLORING ? 'explore' : 'buy';
  return quiz.studies === NO_DEGREE ? 'degree' : 'call';
}

/** Comparación honesta que se enseña junto a la recomendación. Sale de los catálogos. */
export const COMPARE: { label: string; presencial: string; online: string }[] = [
  { label: 'Dónde', presencial: 'Madrid', online: 'Desde donde estés' },
  { label: 'Duración', presencial: '16 meses', online: '12 meses' },
  { label: 'Dedicación', presencial: 'Mañana y tarde', online: '15 a 20 h a la semana' },
  { label: 'Trabajo', presencial: 'Remunerado, desde el primer mes', online: 'No incluye' },
  { label: 'Al terminar', presencial: 'Título IDESIE y Cualificam', online: 'Título IDESIE' },
];
