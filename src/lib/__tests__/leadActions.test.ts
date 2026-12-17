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

import { AUTO_DISCARD_SINCE, autoDiscardNote, daysUntilDiscard, shouldAutoDiscard } from '@/lib/leadActions';

describe('descarte automático a los 7 días sin actualización', () => {
  const since = new Date(AUTO_DISCARD_SINCE).getTime();
  const day = 86400000;
  const open = (over: any = {}) => ({ status: 'contacted' as const, contact_attempts: 1, created_at: new Date(since + day).toISOString(), ...over });

  it('cuenta desde la última actualización y descarta al llegar a 7 días', () => {
    const l = open({ updated_at: new Date(since + 2 * day).toISOString() });
    expect(daysUntilDiscard(l, since + 5 * day)).toBe(4);
    expect(shouldAutoDiscard(l, since + 8.9 * day)).toBe(false);
    expect(shouldAutoDiscard(l, since + 9.1 * day)).toBe(true);
  });

  it('lo antiguo tiene una semana de margen desde que empezó la regla', () => {
    const old = open({ created_at: '2026-10-26T10:00:00Z', updated_at: '2026-10-27T10:00:00Z' });
    expect(shouldAutoDiscard(old, since + 6 * day)).toBe(false);
    expect(shouldAutoDiscard(old, since + 7.1 * day)).toBe(true);
  });

  it('no toca cerrados, pospuestos ni leads con una llamada por delante', () => {
    const t = since + 30 * day;
    expect(daysUntilDiscard(open({ status: 'enrolled' }), t)).toBeNull();
    expect(daysUntilDiscard(open({ status: 'lost' }), t)).toBeNull();
    expect(daysUntilDiscard(open({ next_action_at: new Date(t + day).toISOString() }), t)).toBeNull();
    expect(daysUntilDiscard(open({ status: 'call', call_at: new Date(t + day).toISOString() }), t)).toBeNull();
  });

  it('deja una nota explicando por qué', () => {
    expect(autoDiscardNote('Previa', new Date(since))).toMatch(/^Previa\n\[.*\] Descartado automáticamente: 7 días sin ninguna actualización/);
  });
});


describe('el descarte automático no toca lo que nadie ha contactado', () => {
  const since = new Date(AUTO_DISCARD_SINCE).getTime();
  const day = 86400000;
  it('un lead nuevo sin ningún intento de contacto no se descarta nunca', () => {
    const l = { status: 'new' as const, created_at: new Date(since + day).toISOString(), contact_attempts: 0 };
    expect(daysUntilDiscard(l, since + 60 * day)).toBeNull();
    expect(shouldAutoDiscard(l, since + 60 * day)).toBe(false);
  });
  it('con un intento de contacto sí cuenta la semana', () => {
    const l = { status: 'contacted' as const, created_at: new Date(since + day).toISOString(), contact_attempts: 1, last_contact_at: new Date(since + day).toISOString() };
    expect(shouldAutoDiscard(l, since + 9 * day)).toBe(true);
  });
});
