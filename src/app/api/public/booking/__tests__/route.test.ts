import { describe, it, expect, vi, beforeEach } from 'vitest';

const { state, mockSupabaseAdmin, telegram } = vi.hoisted(() => {
  const state = {
    lead: null as any,
    updated: null as any,
    updateError: null as null | { code?: string },
    free: [] as string[],
  };
  const mockSupabaseAdmin = {
    from: vi.fn(() => {
      const chain: any = {
        select: () => chain,
        eq: () => chain,
        maybeSingle: async () => ({ data: state.lead }),
        update: (row: any) => {
          state.updated = row;
          return { eq: async () => ({ error: state.updateError }) };
        },
      };
      return chain;
    }),
  };
  return { state, mockSupabaseAdmin, telegram: vi.fn().mockResolvedValue(undefined) };
});

vi.mock('@/lib/supabaseAdmin', () => ({ supabaseAdmin: mockSupabaseAdmin }));
vi.mock('@/lib/security', () => ({
  getClientIp: () => '1.2.3.4',
  isBlocked: async () => false,
  reportSuspicious: async () => undefined,
}));
vi.mock('@/lib/telegram', () => ({ sendTelegram: telegram }));
vi.mock('@/lib/leadMailer', () => ({ resolveLeadMailer: async () => null, mailerFor: (m: any) => m, sendLeadMail: vi.fn() }));
vi.mock('@/lib/bookingServer', () => ({
  currentFreeSlots: async () => state.free,
  manageCallUrl: (o: string, id: string, t: string) => `${o}/llamada/${id}?t=${t}`,
}));

process.env.ENCRYPTION_SECRET = 'x'.repeat(40);

import { POST, DELETE } from '../route';
import { leadToken } from '@/lib/metaCapi';

const ID = '11111111-2222-4333-8444-555555555555';
const AT = '2026-12-15T15:00:00.000Z';

function req(method: string, body: any) {
  return new Request('https://www.idesie.com/api/public/booking', {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }) as any;
}

beforeEach(() => {
  state.lead = { id: ID, owner_id: 'o1', name: 'Ana Pérez', email: 'ana@example.com', phone: '+52 55 1111 2222', company: null, message: 'x', status: 'new', notes: null, call_at: null, answers: { needs: ['Máster BIM Online'] }, source: 'landing', kind: 'proposal' };
  state.updated = null;
  state.updateError = null;
  state.free = [AT];
  telegram.mockClear();
});

describe('POST /api/public/booking', () => {
  it('rejects a wrong signature', async () => {
    const res = await POST(req('POST', { id: ID, token: 'f'.repeat(32), at: AT }));
    expect(res.status).toBe(403);
    expect(state.updated).toBeNull();
  });

  it('rejects a slot that is not free', async () => {
    state.free = [];
    const res = await POST(req('POST', { id: ID, token: leadToken(ID), at: AT }));
    expect(res.status).toBe(409);
    expect((await res.json()).code).toBe('slot_taken');
  });

  it('books the call, keeps the lead as pending and stores the country', async () => {
    const res = await POST(req('POST', { id: ID, token: leadToken(ID), at: AT, tz: 'America/Mexico_City', country: 'MX' }));
    expect(res.status).toBe(200);
    expect((await res.json()).mode).toBe('booked');
    expect(state.updated.call_at).toBe(AT);
    expect(state.updated.status).toBeUndefined();
    expect(state.updated.answers.booking).toEqual({ tz: 'America/Mexico_City', country: 'MX', by: 'web' });
    expect(state.updated.notes).toContain('09:00 en México');
    expect(telegram).toHaveBeenCalledOnce();
  });

  it('turns a race on the same slot into a friendly 409', async () => {
    state.updateError = { code: '23505' };
    const res = await POST(req('POST', { id: ID, token: leadToken(ID), at: AT }));
    expect(res.status).toBe(409);
  });

  it('moves an existing call and keeps a contacted lead in its stage', async () => {
    state.lead.call_at = '2026-12-16T15:00:00.000Z';
    state.lead.status = 'contacted';
    const res = await POST(req('POST', { id: ID, token: leadToken(ID), at: AT }));
    expect((await res.json()).mode).toBe('moved');
    expect(state.updated.status).toBeUndefined();
    expect(state.updated.notes).toContain('Ha cambiado su llamada');
  });
});

describe('DELETE /api/public/booking', () => {
  it('cancels and frees the slot', async () => {
    state.lead.call_at = AT;
    const res = await DELETE(req('DELETE', { id: ID, token: leadToken(ID) }));
    expect(res.status).toBe(200);
    expect(state.updated.call_at).toBeNull();
    expect(state.updated.notes).toContain('Ha cancelado');
  });
});
