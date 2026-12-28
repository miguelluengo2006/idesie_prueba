import { describe, expect, it } from 'vitest';
import { CANT_MOVE, EXPLORING, NO_DEGREE, outcomeFor, quizSummary, sanitizeQuiz } from '../enroll';
import { NOTICE_AFTER_MIN, noticeDue } from '../setter/engine';

describe('inscripción por pasos', () => {
  it('cada modalidad tiene su final', () => {
    expect(outcomeFor('presencial', { studies: 'Arquitectura o ingeniería', madrid: CANT_MOVE })).toBe('call');
    expect(outcomeFor('presencial', { studies: NO_DEGREE })).toBe('degree');
    expect(outcomeFor('online', { timeline: 'Lo antes posible' })).toBe('buy');
    expect(outcomeFor('online', { timeline: EXPLORING })).toBe('explore');
  });
  it('descarta lo que no es de la lista', () => {
    expect(sanitizeQuiz('presencial', { studies: NO_DEGREE, madrid: 'x', timeline: EXPLORING })).toEqual({ studies: NO_DEGREE });
    expect(sanitizeQuiz('online', null)).toEqual({});
    expect(quizSummary('presencial', { madrid: 'Sí, me mudaría', studies: 'Otra titulación universitaria' })).toBe('Estudios: Otra titulación universitaria · Madrid: Sí, me mudaría');
  });
});

describe('único aviso a quien no reserva', () => {
  const now = Date.parse('2026-12-29T16:00:00Z'); // 11:00 en Colombia, 17:00 en Madrid
  const ago = (min: number) => new Date(now - min * 60000).toISOString();
  const lead = { setter_mode: 'ai', status: 'new', phone: '+57 300 123 4567', created_at: ago(NOTICE_AFTER_MIN + 1), answers: {} };
  it('sale pasada una hora', () => {
    expect(noticeDue(lead, now)).toBe(true);
    expect(noticeDue({ ...lead, created_at: ago(20) }, now)).toBe(false);
  });
  it('no sale si reservó, si escribió, si ya se le avisó, si solo mira o si es de noche allí', () => {
    expect(noticeDue({ ...lead, call_at: ago(-600) }, now)).toBe(false);
    expect(noticeDue({ ...lead, wa_last_inbound_at: ago(5) }, now)).toBe(false);
    expect(noticeDue({ ...lead, contact_attempts: 1 }, now)).toBe(false);
    expect(noticeDue({ ...lead, answers: { timeline: EXPLORING } }, now)).toBe(false);
    expect(noticeDue({ ...lead, created_at: '2026-12-29T00:00:00Z' }, Date.parse('2026-12-29T08:00:00Z'))).toBe(false);
  });
});
