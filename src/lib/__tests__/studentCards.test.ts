import { describe, expect, it } from 'vitest';
import { studentCards, type AdmissionRow, type PlanLite } from '@/lib/studentCards';

const app = (o: Partial<AdmissionRow> = {}): AdmissionRow => ({ id: 'a', status: 'draft', source: 'web', modality: 'online', cohortId: null, leadId: null, updatedAt: '2026-12-28T10:00:00Z', lastLoginAt: '2026-12-28T10:00:00Z', name: 'Ana Ejemplo', email: 'ana@example.com', phone: '', docs: { required: 2, uploaded: 0, approved: 0, toReview: 0 }, pay: { total: 0, paid: 0, overdue: 0, toConfirm: 0 }, ...o });
const plan = (o: Partial<PlanLite> = {}): PlanLite => ({ id: 'p', firstName: 'Ana', lastName: 'Ejemplo', email: 'ANA@example.com', phone: '', status: 'active', access: 'open', overdue: 0, shouldClose: false, shouldOpen: false, installments: [{ position: 1, status: 'paid', amountCents: 100 }, { position: 2, status: 'pending', amountCents: 100 }], ...o });
const states = (c: { steps: { state: string }[] }) => c.steps.map((s) => s.state).join(' ');

describe('tarjetas de alumnos', () => {
  it('une solicitud y plan por email, sin duplicar a la persona', () => {
    const [c, ...rest] = studentCards([app({ status: 'accepted', docs: { required: 2, uploaded: 2, approved: 2, toReview: 0 } })], [plan()]);
    expect(rest).toHaveLength(0);
    expect(states(c)).toBe('done done done done');
    expect(c.next).toBe('Al día con sus cuotas');
  });
  it('enseña a quien solo tiene plan y no a los planes cancelados', () => {
    const cards = studentCards([], [plan({ id: 'x', email: 'otra@example.com' }), plan({ id: 'y', status: 'cancelled' })]);
    expect(cards.map((c) => c.key)).toEqual(['x']);
    expect(cards[0].href).toBe('/portal/cuotas?open=x');
  });
  it('dice qué toca y de quién es el turno', () => {
    const one = (o: Partial<AdmissionRow>, p: PlanLite[] = []) => { const c = studentCards([app(o)], p)[0]; return [c.turn, c.cta, c.next]; };
    expect(one({ docs: { required: 2, uploaded: 1, approved: 0, toReview: 1 } })).toEqual(['team', 'Revisar', 'Ha subido 1 documento']);
    expect(one({ status: 'submitted' })[1]).toBe('Decidir admisión');
    expect(one({ docs: { required: 2, uploaded: 1, approved: 1, toReview: 0 } })).toEqual(['student', 'Ver ficha', 'Le falta 1 documento']);
    expect(one({ source: 'invite', lastLoginAt: null })[2]).toBe('Invitado, aún no ha entrado');
    expect(one({ status: 'accepted' })[1]).toBe('Crear plan');
    expect(one({ status: 'accepted', modality: 'presencial' })[1]).toBe('Crear pago');
    expect(one({ status: 'accepted' }, [plan({ access: 'not_started', shouldOpen: true })])[1]).toBe('Abrir campus');
    expect(one({ status: 'rejected' }, [])[0]).toBe('closed');
  });
  it('quien necesita al equipo va primero; el presencial no tiene paso de campus', () => {
    const cards = studentCards([app({ id: 'w', email: 'w@example.com' }), app({ id: 't', email: 't@example.com', status: 'submitted', modality: 'presencial' })], []);
    expect(cards.map((c) => c.key)).toEqual(['t', 'w']);
    expect(cards[0].steps).toHaveLength(3);
  });
});
