import { describe, expect, it } from 'vitest';
import { applyLeadAction, atTenMadrid, MAX_ATTEMPTS, phoneFlag, phoneKey } from '@/lib/leadActions';

const NOW = new Date('2026-12-02T15:30:00Z'); // 16:30 en Madrid (invierno)
const base = { status: 'new' as const, notes: null, contact_attempts: 0 };

describe('leadActions', () => {
  it('programa el próximo contacto a las 10:00 de Madrid', () => {
    expect(atTenMadrid(NOW, 1).toISOString()).toBe('2026-12-03T09:00:00.000Z');
    expect(atTenMadrid(new Date('2026-07-01T12:00:00Z'), 1).toISOString()).toBe('2026-07-02T08:00:00.000Z');
  });

  it('enviar un WhatsApp a un lead nuevo lo pasa a contactado, anota y vuelve a la cola en 2 días', () => {
    const r = applyLeadAction(base, { action: 'whatsapp', detail: 'Agendar una llamada' }, NOW);
    expect(r.status).toBe('contacted');
    expect(r.contact_attempts).toBe(1);
    expect(r.last_contact_at).toBe(NOW.toISOString());
    expect(r.next_action_at).toBe('2026-12-04T09:00:00.000Z');
    expect(r.notes).toMatch(/WhatsApp enviado: Agendar una llamada$/);
  });

  it('no hace retroceder a quien ya está en admisión', () => {
    expect(applyLeadAction({ ...base, status: 'admission' }, { action: 'whatsapp' }, NOW).status).toBe('admission');
  });

  it('«No contesta» reintenta mañana y, tras varios intentos, pasa a seguimiento semanal', () => {
    const r1 = applyLeadAction(base, { action: 'no_answer' }, NOW);
    expect(r1.next_action_at).toBe('2026-12-03T09:00:00.000Z');
    expect(r1.notes).toMatch(/No contesta \(intento 1\)/);
    const rN = applyLeadAction({ ...base, status: 'contacted', contact_attempts: MAX_ATTEMPTS - 1 }, { action: 'no_answer' }, NOW);
    expect(rN.status).toBe('followup');
    expect(rN.next_action_at).toBe('2026-12-09T09:00:00.000Z');
  });

  it('descartar o matricular lo saca de la cola', () => {
    const lost = applyLeadAction(base, { action: 'not_fit', detail: 'Sin titulación' }, NOW);
    expect(lost.status).toBe('lost');
    expect(lost.next_action_at).toBeNull();
    expect(lost.notes).toMatch(/Descartado: Sin titulación/);
    expect(applyLeadAction(base, { action: 'enrolled' }, NOW).next_action_at).toBeNull();
  });

  it('las notas se van sumando', () => {
    const r = applyLeadAction({ ...base, notes: 'Primera' }, { action: 'interested' }, NOW);
    expect(r.status).toBe('admission');
    expect(r.notes.split('\n')).toHaveLength(2);
  });

  it('posponer limita los días', () => {
    expect(applyLeadAction(base, { action: 'snooze', days: 3 }, NOW).next_action_at).toBe('2026-12-05T09:00:00.000Z');
    expect(applyLeadAction(base, { action: 'snooze', days: 999 }, NOW).notes).toMatch(/60 días/);
  });

  it('bandera y clave por teléfono', () => {
    expect(phoneFlag('+591 77 123 456')).toBe('🇧🇴');
    expect(phoneFlag('+51 985 733 111')).toBe('🇵🇪');
    expect(phoneFlag('600112233')).toBe('🇪🇸');
    expect(phoneFlag('+1 809 555 1234')).toBe('🇩🇴');
    expect(phoneKey('+34 600 11 22 33')).toBe(phoneKey('600112233'));
  });
});
