import { DEFAULT_SETTINGS, applySettings } from '@/lib/gisellaSettings';
import { describe, expect, it } from 'vitest';
import { CANT_MOVE, EXPLORING, FIRST_JOB, KEEP_JOB, NO_DEGREE, PART_TIME, QUESTIONS, guideQuestions, outcomeFor, quizSummary, recommend, sanitizeQuiz, type Quiz } from '../enroll';
import { NOTICE_AFTER_MIN, noticeDue } from '../setter/engine';

const FULL = QUESTIONS.time.options[0];

describe('recomendación de modalidad', () => {
  it('no pregunta lo que ya no cambia nada', () => {
    expect(guideQuestions({})).toEqual(['goal', 'madrid', 'time']);
    expect(guideQuestions({ goal: KEEP_JOB })).toEqual(['goal']);
    expect(guideQuestions({ goal: FIRST_JOB, madrid: CANT_MOVE })).toEqual(['goal', 'madrid']);
  });
  it('nunca recomienda el presencial a quien no puede hacerlo', () => {
    for (const goal of QUESTIONS.goal.options) for (const madrid of QUESTIONS.madrid.options) for (const time of QUESTIONS.time.options) {
      const q: Quiz = { goal, madrid, time };
      const r = recommend(q);
      const blocked = goal === KEEP_JOB || madrid === CANT_MOVE || time === PART_TIME;
      expect(r.program).toBe(blocked ? 'online' : 'presencial');
      expect(r[r.program]).toBeGreaterThan(r[r.program === 'online' ? 'presencial' : 'online']);
      expect(r.reasons.length).toBeGreaterThan(0);
    }
  });
  it('dice que el online no lleva trabajo a quien busca empleo', () => {
    expect(recommend({ goal: FIRST_JOB, madrid: CANT_MOVE }).note).toContain('no incluye trabajo remunerado');
    expect(recommend({ goal: FIRST_JOB, madrid: 'Sí, me mudaría', time: FULL }).note).toBeNull();
  });
  it('avisa al equipo si elige otra distinta de la recomendada', () => {
    expect(quizSummary('presencial', { goal: KEEP_JOB })).toBe('Busca: Crecer sin dejar mi trabajo · Le encajaba más el online, ha preferido el presencial');
    expect(quizSummary('online', { goal: KEEP_JOB })).toBe('Busca: Crecer sin dejar mi trabajo');
    expect(quizSummary('online', { timeline: EXPLORING })).toBe(`Empezar: ${EXPLORING}`);
  });
  it('cada modalidad tiene su final', () => {
    expect(outcomeFor('presencial', { studies: 'Arquitectura o ingeniería' })).toBe('call');
    expect(outcomeFor('presencial', { studies: NO_DEGREE })).toBe('degree');
    expect(outcomeFor('online', { timeline: 'Lo antes posible' })).toBe('buy');
    expect(outcomeFor('online', { timeline: EXPLORING })).toBe('explore');
  });
  it('descarta lo que no es de la lista', () => {
    expect(sanitizeQuiz({ studies: NO_DEGREE, madrid: 'x', goal: 3 })).toEqual({ studies: NO_DEGREE });
    expect(sanitizeQuiz(null)).toEqual({});
  });
});

describe('único aviso a quien no reserva', () => {
  const now = Date.parse('2026-12-29T16:00:00Z'); // 11:00 en Colombia, 17:00 en Madrid
  const ago = (min: number) => new Date(now - min * 60000).toISOString();
  const lead = { setter_mode: 'ai', status: 'new', phone: '+57 300 123 4567', created_at: ago(NOTICE_AFTER_MIN + 1), answers: {} };
  it('sale pasada una hora', () => {
    expect(noticeDue(lead, now)).toBe(false); // apagado en los ajustes
    applySettings({ ...DEFAULT_SETTINGS, manual: false, paid: true, first: true });
    expect(noticeDue(lead, now)).toBe(true);
    applySettings({ ...DEFAULT_SETTINGS, manual: false, paid: true, first: true, firstAfterMin: 180 });
    expect(noticeDue(lead, now)).toBe(false);
    applySettings({ ...DEFAULT_SETTINGS, manual: false, paid: true, first: true });
    expect(noticeDue({ ...lead, created_at: ago(5) }, now)).toBe(false);
  });
  it('no sale si reservó, si escribió, si ya se le avisó, si solo mira o si es de noche allí', () => {
    expect(noticeDue({ ...lead, call_at: ago(-600) }, now)).toBe(false);
    expect(noticeDue({ ...lead, wa_last_inbound_at: ago(5) }, now)).toBe(false);
    expect(noticeDue({ ...lead, contact_attempts: 1 }, now)).toBe(false);
    expect(noticeDue({ ...lead, answers: { timeline: EXPLORING } }, now)).toBe(false);
    expect(noticeDue({ ...lead, created_at: '2026-12-29T00:00:00Z' }, Date.parse('2026-12-29T08:00:00Z'))).toBe(false);
  });
});
