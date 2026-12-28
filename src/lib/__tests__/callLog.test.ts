import { describe, expect, it } from 'vitest';
import { callsToLog, needsCallLog } from '@/lib/callLog';
import { ALL_SECTIONS, locate } from '@/components/portal/nav';

const now = Date.parse('2026-12-28T12:00:00Z');
const past = '2026-12-27T10:00:00Z';

describe('llamadas sin apuntar', () => {
  it('pregunta aunque la reserva ya la pusiera en «Llamada»', () => {
    expect(needsCallLog({ status: 'call', call_at: past, last_contact_at: '2026-12-26T10:00:00Z' }, now)).toBe(true);
    expect(needsCallLog({ status: 'new', call_at: past }, now)).toBe(true);
  });
  it('no pregunta si ya se apuntó, si aún no ha terminado, si está cerrada o si es muy antigua', () => {
    expect(needsCallLog({ status: 'admission', call_at: past, last_contact_at: '2026-12-27T10:40:00Z' }, now)).toBe(false);
    expect(needsCallLog({ status: 'call', call_at: '2026-12-28T11:45:00Z' }, now)).toBe(false);
    expect(needsCallLog({ status: 'lost', call_at: past }, now)).toBe(false);
    expect(needsCallLog({ status: 'paid', call_at: past }, now)).toBe(false);
    expect(needsCallLog({ status: 'call', call_at: '2026-11-20T10:00:00Z' }, now)).toBe(false);
    expect(needsCallLog({ status: 'new', call_at: null }, now)).toBe(false);
  });
  it('la más reciente, primero', () => {
    const rows = [{ status: 'call', call_at: '2026-12-20T10:00:00Z' }, { status: 'call', call_at: past }];
    expect(callsToLog(rows, now)[0].call_at).toBe(past);
  });
});

describe('mapa del CRM', () => {
  it('encuentra la sección y la pestaña de cada ruta', () => {
    expect(locate('/portal')?.section.id).toBe('hoy');
    expect(locate('/portal/calls')?.page.label).toBe('Llamadas');
    expect(locate('/portal/calls/horario')?.page.label).toBe('Mi horario');
    expect(locate('/portal/conversaciones')?.section.id).toBe('chats');
    expect(locate('/portal/campaigns/abc')?.section.id).toBe('emails');
    expect(locate('/portal/inventada')).toBeNull();
  });
  it('no repite direcciones', () => {
    const hrefs = ALL_SECTIONS.flatMap((s) => s.pages.map((p) => p.href));
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });
});
