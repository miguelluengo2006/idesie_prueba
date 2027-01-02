import { describe, expect, it } from 'vitest';
import { apiUrl, bookingLink, calendlyRef, inviteeAnswers, inviteePhone, joinUrl, leadFromRef, type CalendlyInvitee } from '@/lib/calendly';
import { bookedCall, buildSystemPrompt } from '@/lib/setter/brain';

const LEAD = '0f8fad5b-d9cb-469f-a165-70867728950e';
const inv = (over: Partial<CalendlyInvitee> = {}): CalendlyInvitee => ({ uri: 'https://api.calendly.com/scheduled_events/E1/invitees/I1', email: 'ana@example.com', name: 'Ana', status: 'active', ...over });

describe('calendly ref', () => {
  it('vuelve al lead solo con la firma buena', () => {
    const ref = calendlyRef(LEAD);
    expect(leadFromRef(ref)).toBe(LEAD);
    expect(leadFromRef(ref.toUpperCase())).toBe(LEAD);
    expect(leadFromRef(`${LEAD}.0000000000000000`)).toBeNull();
    expect(leadFromRef(LEAD)).toBeNull();
    expect(leadFromRef(null)).toBeNull();
  });
});

describe('apiUrl', () => {
  it('acepta las URIs del widget y de la API y rechaza el resto', () => {
    expect(apiUrl('https://calendly.com/api/v2/scheduled_events/AAAAAAAA/invitees/BBBBBBBB')).toBe('https://api.calendly.com/scheduled_events/AAAAAAAA/invitees/BBBBBBBB');
    expect(apiUrl('https://api.calendly.com/scheduled_events/AAAAAAAA')).toBe('https://api.calendly.com/scheduled_events/AAAAAAAA');
    expect(apiUrl('https://evil.com/scheduled_events/AAAAAAAA')).toBeNull();
    expect(apiUrl('https://api.calendly.com/users/me')).toBeNull();
    expect(apiUrl('https://api.calendly.com/scheduled_events/AAAAAAAA/invitees/BBBBBBBB?x=1')).toBeNull();
  });
});

describe('bookingLink', () => {
  it('rellena los datos, la referencia y el widget', () => {
    const u = new URL(bookingLink('https://calendly.com/admisiones/30min', { name: 'Ana Pérez', email: 'ana@example.com', phone: '+573001112233', leadId: LEAD, source: 'landing', campaign: 'Máster BIM Online', embed: true }));
    expect(u.searchParams.get('name')).toBe('Ana Pérez');
    expect(u.searchParams.get('email')).toBe('ana@example.com');
    expect(u.searchParams.get('location')).toBe('+573001112233');
    expect(u.searchParams.get('utm_source')).toBe('landing');
    expect(u.searchParams.get('utm_campaign')).toBe('Máster BIM Online');
    expect(leadFromRef(u.searchParams.get('utm_content'))).toBe(LEAD);
    expect(u.searchParams.get('embed_type')).toBe('Inline');
    expect(u.searchParams.get('primary_color')).toBe('006cff');
  });
  it('sin lead no lleva referencia ni datos', () => {
    const u = new URL(bookingLink('https://calendly.com/admisiones/30min'));
    expect(u.searchParams.get('utm_content')).toBeNull();
    expect(u.searchParams.get('name')).toBeNull();
    expect(u.searchParams.get('embed_type')).toBeNull();
  });
});

describe('lectura de reservas', () => {
  it('saca el enlace de la videollamada', () => {
    expect(joinUrl({ type: 'google_conference', join_url: 'https://meet.google.com/abc-defg-hij' })).toBe('https://meet.google.com/abc-defg-hij');
    expect(joinUrl({ type: 'outbound_call', location: '+34600000000' })).toBeNull();
    expect(joinUrl(null)).toBeNull();
  });
  it('encuentra el teléfono en la ubicación, los SMS o la pregunta', () => {
    expect(inviteePhone(inv(), { uri: 'e', status: 'active', start_time: '', location: { type: 'outbound_call', location: '+34 600 11 22 33' } })).toBe('+34600112233');
    expect(inviteePhone(inv({ text_reminder_number: '0057 300 111 2233' }))).toBe('+573001112233');
    expect(inviteePhone(inv({ questions_and_answers: [{ question: 'Tu WhatsApp', answer: '+52 55 1234 5678' }] }))).toBe('+525512345678');
    expect(inviteePhone(inv({ questions_and_answers: [{ question: '¿Qué estudiaste?', answer: 'Arquitectura' }] }))).toBeNull();
  });
  it('guarda las respuestas menos el teléfono', () => {
    expect(inviteeAnswers(inv({ questions_and_answers: [{ question: 'Teléfono', answer: '+34600' }, { question: '¿Qué estudiaste?', answer: 'Arquitectura' }] }))).toEqual(['¿Qué estudiaste: Arquitectura']);
  });
});

describe('Gisella con Calendly', () => {
  it('manda el enlace en lugar de proponer horas', () => {
    const p = buildSystemPrompt('', new Date('2027-01-02T10:00:00Z'), { calendly: true });
    expect(p).toContain('pide su enlace personal (enlace_llamada)');
    expect(p).not.toContain('ver_huecos');
    const old = buildSystemPrompt('', new Date('2027-01-02T10:00:00Z'), { calendly: false });
    expect(old).toContain('ver_huecos');
  });
  it('para cambiar una llamada ya reservada, el enlace', () => {
    const t = bookedCall('2027-01-05T10:00:00Z', new Date('2027-01-02T10:00:00Z'), true);
    expect(t).toContain('enlace_llamada');
    expect(t).not.toContain('ver_huecos');
  });
});
