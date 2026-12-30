import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/onlineStatus', async (o) => ({ ...(await o<object>()), ONLINE_OPEN: false, onWaitlist: (l: any) => l.answers?.waitlist === 'online' }));

import { waitlistEmail } from '../emailTemplates';
import { gisellaPrompt } from '../gisella';
import { daysUntilDiscard } from '../leadActions';
import { wantsOnline } from '../onlineStatus';
import { dueKind, leadItem, situation } from '../outboxServer';
import { buildSystemPrompt, sharedLinks } from '../setter/brain';
import { setterKnowledge } from '../setter/knowledge';
import { SEED_PRODUCTS, buildQuote } from '../shop';
import { LIBRARY, RETIRED } from '../waLibrary';

const now = Date.parse('2026-12-30T11:00:00Z');
const t = (h: number) => new Date(now + h * 3600000).toISOString();
const lead = (o: object = {}) => ({ id: '11111111-1111-4111-8111-111111111111', name: 'Ana Ruiz', phone: '+34600000000', email: 'ana@example.com', status: 'contacted', answers: { needs: ['Máster BIM Online'] }, created_at: t(-90), updated_at: t(-30), last_contact_at: t(-30), contact_attempts: 1, wa_last_inbound_at: null, setter_followups: 0, call_at: null, ...o }) as any;

describe('máster online sin abrir', () => {
  it('no se puede comprar, ni solo ni con otro', () => {
    expect(buildQuote(SEED_PRODUCTS, ['master-bim-online'])).toMatchObject({ ok: false, totalCents: 0, error: expect.stringContaining('todavía no está abierto') });
    expect(buildQuote(SEED_PRODUCTS, ['master-bim-full-time', 'master-bim-online']).ok).toBe(false);
    expect(buildQuote(SEED_PRODUCTS, ['master-bim-full-time']).ok).toBe(true);
  });
  it('Gisella no lo vende: sin precio, sin enlaces de compra y avisando de que no está abierto', () => {
    const links = sharedLinks('https://x.es').map((l) => l.url).join(' ');
    expect(links).toContain('presencial');
    expect(links).not.toMatch(/online/);
    const p = buildSystemPrompt(setterKnowledge(), new Date(now), { site: 'https://x.es' });
    expect(p).toContain('el Máster BIM Online todavía no está abierto');
    expect(p).toContain('TODAVÍA NO ESTÁ ABIERTO');
    expect(p).not.toMatch(/2\.500|tienda\/master-bim-online|enlace para reservar/);
    const crm = gisellaPrompt('', '2.500 €');
    expect(crm).not.toMatch(/2\.500|700 €|tienda\/master-bim-online/);
    expect(crm).toContain('lista de espera');
  });
  it('al que lo quiere se le dice, y ya en la lista no se le insiste ni se le descarta', () => {
    expect(situation(lead(), 'followup', now).before).toEqual(['idesie_online_espera']);
    expect(leadItem(lead(), 'followup', now).text).toMatch(/Todavía no está abierto.*presencial/);
    expect(leadItem(lead(), 'followup', now).text).not.toContain('agendar-llamada');
    expect(situation(lead({ answers: { needs: ['Máster BIM Presencial (Madrid)'] } }), 'followup', now).before).not.toContain('idesie_online_espera');
    const listed = lead({ answers: { needs: ['Máster BIM Online'], waitlist: 'online' } });
    expect([dueKind(lead(), now), dueKind(listed, now)]).toEqual(['followup', null]);
    // Si pregunta algo y nadie le contesta, sí sale
    expect(dueKind({ ...listed, wa_last_inbound_at: t(-28) }, now)).toBe('followup');
    const old = { last_contact_at: t(-24 * 30), updated_at: t(-24 * 30), created_at: t(-24 * 40) };
    expect([daysUntilDiscard({ ...lead(), ...old }, now), daysUntilDiscard({ ...listed, ...old }, now)]).toEqual([0, null]);
  });
  it('vale lo último que dijo: si cambia al presencial, deja de contar', () => {
    expect(wantsOnline(lead())).toBe(true);
    expect(wantsOnline(lead({ answers: { needs: ['Máster BIM Online'], setter: { modalidad: 'presencial' } } }))).toBe(false);
    expect(wantsOnline(lead({ answers: { needs: ['Máster BIM Presencial'], setter: { modalidad: 'online' } } }))).toBe(true);
  });
  it('las plantillas que lo ofrecen se retiran y el email no promete fecha ni llamada', () => {
    expect(RETIRED).toEqual(['idesie_info_online']);
    expect(LIBRARY.map((x) => x.name)).toContain('idesie_online_espera');
    const m = waitlistEmail({ name: 'Ana Ruiz', interest: 'Máster BIM Online', siteUrl: 'https://x.es/' });
    expect(m.text).toContain('Hola Ana, te hemos apuntado');
    expect(m.html).not.toMatch(/€|Elegir día/);
  });
});
