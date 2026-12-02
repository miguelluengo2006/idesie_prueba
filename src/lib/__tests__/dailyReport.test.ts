import { describe, expect, it } from 'vitest';
import { buildDailyReport } from '@/lib/dailyReport';

const NOW = new Date('2026-12-10T08:30:00Z');
const h = 3600000;
const lead = (over: any) => ({ id: over.id, name: over.name ?? 'Ana Ruiz', phone: over.phone ?? '+34 600 111 222', status: over.status ?? 'new', source: 'landing', created_at: over.created_at ?? new Date(NOW.getTime() - 2 * h).toISOString(), ...over });

describe('informe diario', () => {
  it('resume leads de 24 h por país, el embudo, el objetivo y lo urgente', () => {
    const text = buildDailyReport(
      [
        lead({ id: 'a', phone: '+591 77 123 456' }),
        lead({ id: 'b' }),
        lead({ id: 'c', name: 'Laura Pérez', created_at: new Date(NOW.getTime() - 50 * h).toISOString() }),
        lead({ id: 'd', status: 'enrolled', created_at: '2026-12-03T10:00:00Z' }),
      ] as any,
      { now: NOW, meta: { spend: 20, leads: 4, byCountry: [{ country: 'ES', spend: 12, leads: 3 }, { country: 'MX', spend: 8, leads: 1 }] } }
    );
    expect(text).toMatch(/Matrículas: 1 de 15/);
    expect(text).toMatch(/Leads últimas 24 h: 2/);
    expect(text).toMatch(/🇧🇴 Bolivia 1/);
    expect(text).toMatch(/Meta ayer:<\/b> 20,00 € · 4 leads · 5,00 € por lead/);
    expect(text).toMatch(/1 sin atender desde hace más de 24 h: Laura/);
  });

  it('escapa los nombres para el HTML de Telegram', () => {
    const text = buildDailyReport([lead({ id: 'x', name: '<b>Hack', created_at: new Date(NOW.getTime() - 30 * h).toISOString() })] as any, { now: NOW });
    expect(text).toContain('&lt;b&gt;Hack');
  });
});
