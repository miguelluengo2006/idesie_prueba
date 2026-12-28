/**
 * Inscripción por pasos de la landing: cada modalidad tiene sus dos preguntas y su final.
 * Puro (sin red ni base de datos): lo usan el formulario y la API, que solo acepta respuestas de esta lista.
 */
import { TIMELINE_OPTIONS } from '@/lib/booking';

export type EnrollProgram = 'presencial' | 'online';
export type QuizKey = 'studies' | 'madrid' | 'situation' | 'timeline';
export type Quiz = Partial<Record<QuizKey, string>>;
export interface Question { key: QuizKey; title: string; label: string; options: string[] }

export const NO_DEGREE = 'Sin titulación universitaria';
export const CANT_MOVE = 'No puedo mudarme';
export const EXPLORING = TIMELINE_OPTIONS[2];

export const QUESTIONS: Record<EnrollProgram, Question[]> = {
  presencial: [
    { key: 'studies', title: '¿Qué has estudiado?', label: 'Estudios', options: ['Arquitectura o ingeniería', 'Otra titulación universitaria', 'Todavía estoy estudiando', NO_DEGREE] },
    { key: 'madrid', title: '¿Podrías vivir en Madrid durante el máster?', label: 'Madrid', options: ['Ya vivo en Madrid', 'Sí, me mudaría', CANT_MOVE] },
  ],
  online: [
    { key: 'situation', title: '¿Cuál es tu situación?', label: 'Situación', options: ['Trabajo en el sector', 'Tengo la titulación y busco empleo', 'Todavía estoy estudiando', 'Vengo de otro sector'] },
    { key: 'timeline', title: '¿Cuándo quieres empezar?', label: 'Empezar', options: TIMELINE_OPTIONS },
  ],
};

export const programFromInterest = (interest: string): EnrollProgram => (/online/i.test(interest) ? 'online' : 'presencial');

/** Solo las preguntas de esa modalidad y solo respuestas de la lista. */
export function sanitizeQuiz(program: EnrollProgram, input: unknown): Quiz {
  const src = input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
  const out: Quiz = {};
  for (const q of QUESTIONS[program]) {
    const v = src[q.key];
    if (typeof v === 'string' && q.options.includes(v)) out[q.key] = v;
  }
  return out;
}

/** «Estudios: Arquitectura o ingeniería · Madrid: Sí, me mudaría», para el CRM, el email y Telegram. */
export const quizSummary = (program: EnrollProgram, quiz: Quiz) =>
  QUESTIONS[program].filter((q) => quiz[q.key]).map((q) => `${q.label}: ${quiz[q.key]}`).join(' · ');

/**
 * Qué se le ofrece al terminar:
 *  - call: elegir día y hora (presencial que encaja)
 *  - degree: el presencial pide titulación; se explica antes de ofrecer la llamada
 *  - buy: precio y reserva del online, o hablar antes
 *  - explore: aún está mirando; se le deja el programa sin insistir
 */
export function outcomeFor(program: EnrollProgram, quiz: Quiz): 'call' | 'degree' | 'buy' | 'explore' {
  if (program === 'online') return quiz.timeline === EXPLORING ? 'explore' : 'buy';
  return quiz.studies === NO_DEGREE ? 'degree' : 'call';
}
