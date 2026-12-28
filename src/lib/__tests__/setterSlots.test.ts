import { describe, expect, it } from 'vitest';
import { countryFromText, leadTimeZone, slotMenu } from '@/lib/setter/slots';
import { newWhatsappLeadText, tomasFailedText, leadClosedText } from '@/lib/setter/teamRelay';

// Lunes 21 dic 2026: 10:00, 10:30 y 17:00 en Madrid (UTC+1); martes 22: 11:00
const SLOTS = ['2026-12-21T09:00:00.000Z', '2026-12-21T09:30:00.000Z', '2026-12-21T16:00:00.000Z', '2026-12-22T10:00:00.000Z'];

describe('countryFromText', () => {
  it('reconoce países con y sin tildes', () => {
    expect(countryFromText('Colombia')?.code).toBe('CO');
    expect(countryFromText('mexico')?.code).toBe('MX');
    expect(countryFromText('Vivo en Perú')?.code).toBe('PE');
    expect(countryFromText('Tenerife')?.code).toBe('IC');
    expect(countryFromText('Madrid')?.code).toBe('ES');
    expect(countryFromText('')).toBeUndefined();
    expect(countryFromText('Marte')).toBeUndefined();
  });
});

describe('leadTimeZone', () => {
  it('usa el prefijo del teléfono', () => {
    expect(leadTimeZone({ phone: '+573001234567', answers: {} }).tz).toBe('America/Bogota');
    expect(leadTimeZone({ phone: '573001234567', answers: {} }).tz).toBe('America/Bogota');
  });
  it('prefiere el país que dice la persona y la zona guardada al reservar', () => {
    expect(leadTimeZone({ phone: '+34600000000', answers: {} }, 'México').tz).toBe('America/Mexico_City');
    expect(leadTimeZone({ phone: '+34600000000', answers: { booking: { tz: 'America/Lima', country: 'PE' } } }).tz).toBe('America/Lima');
    expect(leadTimeZone({ phone: null, answers: { setter: { pais: 'Chile' } } }).tz).toBe('America/Santiago');
  });
  it('sin pistas, Madrid y lo marca como desconocido', () => {
    const r = leadTimeZone({ phone: '3001234567', answers: {} });
    expect(r.tz).toBe('Europe/Madrid');
    expect(r.known).toBe(false);
  });
});

describe('slotMenu', () => {
  it('da las horas en Madrid con el instante exacto para reservar', () => {
    const m = slotMenu(SLOTS, 'Europe/Madrid');
    expect(m).toContain('hora de Madrid');
    expect(m).toContain('Lunes, 21 de diciembre');
    expect(m).toContain('- 10:00 · inicio: 2026-12-21T09:00:00.000Z');
    expect(m).toContain('Martes, 22 de diciembre');
  });
  it('en la hora local de la persona, con la de Madrid al lado y sin horas de madrugada', () => {
    const m = slotMenu(SLOTS, 'America/Bogota', { placeName: 'Colombia' });
    expect(m).toContain('hora de Colombia');
    expect(m).toContain('- 11:00 (17:00 en Madrid) · inicio: 2026-12-21T16:00:00.000Z');
    // 10:00 en Madrid son las 4:00 en Bogotá: no se ofrece
    expect(m).not.toContain('2026-12-21T09:00:00.000Z');
  });
  it('filtra un día concreto y avisa si no queda nada', () => {
    const m = slotMenu(SLOTS, 'Europe/Madrid', { day: '2026-12-22' });
    expect(m).toContain('2026-12-22T10:00:00.000Z');
    expect(m).not.toContain('2026-12-21T09:00:00.000Z');
    expect(slotMenu(SLOTS, 'Europe/Madrid', { day: '2026-12-25' })).toContain('No queda ningún hueco');
    expect(slotMenu([], 'Europe/Madrid')).toContain('Pasa la conversación a una persona');
  });
  it('recorta los días largos y dice cuántas horas más hay', () => {
    const many = Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(2026, 11, 21, 8, 0) + i * 1800000).toISOString());
    const m = slotMenu(many, 'Europe/Madrid', { perDay: 5 });
    expect(m).toContain('y 7 horas más ese día');
  });
});

describe('avisos de Telegram de Gisella', () => {
  const lead = { id: 'x', name: 'Ana <b>', phone: '+34600000000' };
  it('escapan el HTML y dicen lo importante', () => {
    expect(newWhatsappLeadText(lead, 'Hola, info del máster', true)).toContain('Nuevo lead por WhatsApp');
    expect(newWhatsappLeadText(lead, 'Hola', true)).toContain('Ana &lt;b&gt;');
    expect(newWhatsappLeadText(lead, 'Hola', false)).toContain('Lo lleva el equipo');
    expect(tomasFailedText(lead, '(#10) error')).toContain('no ha podido contestar');
    expect(leadClosedText(lead, 'No le interesa')).toContain('No le interesa');
  });
});
