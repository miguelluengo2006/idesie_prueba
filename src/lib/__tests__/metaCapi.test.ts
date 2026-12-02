import { describe, expect, it, beforeEach } from 'vitest';
import crypto from 'crypto';
import { capiPayload, leadToken, normalizePhone, validLeadToken } from '@/lib/metaCapi';

const sha = (v: string) => crypto.createHash('sha256').update(v).digest('hex');

describe('metaCapi', () => {
  beforeEach(() => {
    process.env.ENCRYPTION_SECRET = 'x'.repeat(40);
  });

  it('normaliza teléfonos con y sin prefijo', () => {
    expect(normalizePhone('+34 600 11 22 33')).toBe('34600112233');
    expect(normalizePhone('600112233')).toBe('34600112233');
    expect(normalizePhone('0058 424 1234567')).toBe('584241234567');
    expect(normalizePhone('+51 985 733 111')).toBe('51985733111');
  });

  it('hashea los datos personales y respeta el event_id del píxel', () => {
    const body = capiPayload(
      { eventName: 'Lead', eventId: 'lead-abc', sourceUrl: 'https://www.idesie.com/landing', email: ' Ana@Mail.com ', phone: '600112233', name: 'Ana López', ip: '1.2.3.4', userAgent: 'UA', fbp: 'fb.1.123.456', fbc: 'bad' },
      new Date('2026-12-02T10:00:00Z')
    );
    const ev = body.data[0];
    expect(ev.event_id).toBe('lead-abc');
    expect(ev.action_source).toBe('website');
    expect(ev.user_data.em).toEqual([sha('ana@mail.com')]);
    expect(ev.user_data.ph).toEqual([sha('34600112233')]);
    expect(ev.user_data.fn).toEqual([sha('ana')]);
    expect(ev.user_data.ln).toEqual([sha('lópez')]);
    expect(ev.user_data.fbp).toBe('fb.1.123.456');
    expect(ev.user_data.fbc).toBeUndefined();
    expect(JSON.stringify(body)).not.toContain('Ana@Mail.com');
  });

  it('solo acepta la firma del propio lead', () => {
    const t = leadToken('11111111-1111-1111-1111-111111111111');
    expect(validLeadToken('11111111-1111-1111-1111-111111111111', t)).toBe(true);
    expect(validLeadToken('22222222-2222-2222-2222-222222222222', t)).toBe(false);
    expect(validLeadToken('11111111-1111-1111-1111-111111111111', 'nope')).toBe(false);
  });
});
