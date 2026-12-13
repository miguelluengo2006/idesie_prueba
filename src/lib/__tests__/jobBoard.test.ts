import { describe, expect, it, vi } from 'vitest';

vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock('@/lib/supabaseAdmin', () => ({ supabaseAdmin: {} }));

import { isOfferVisible, isWellFormedToken, normalizeEmail, offerRowFromBody, parseMemberList } from '@/lib/jobBoard';
import { hashToken, loginEmail, newToken, sessionCookieOptions } from '@/lib/jobBoardServer';

const base = { title: 'BIM Coordinator', company: 'Ferrovial', modality: 'presencial', status: 'published' };

describe('bolsa de empleo · tokens', () => {
  it('cada token es único, de 256 bits y en base64url; se guarda solo su huella', () => {
    const a = newToken();
    const b = newToken();
    expect(a.token).not.toBe(b.token);
    expect(isWellFormedToken(a.token)).toBe(true);
    expect(a.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(a.hash).not.toContain(a.token);
    expect(hashToken(a.token)).toBe(a.hash);
  });

  it('descarta tokens mal formados sin tocar la base de datos', () => {
    for (const t of ['', 'abc', 'x'.repeat(44), "' OR 1=1 --".padEnd(43, 'a'), null, 42]) expect(isWellFormedToken(t)).toBe(false);
  });

  it('la cookie de sesión no la puede leer el JavaScript y solo viaja por HTTPS', () => {
    expect(sessionCookieOptions(3600_000)).toEqual({ httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 3600 });
  });

  it('el email del enlace escapa el nombre (sin HTML inyectado)', () => {
    const m = loginEmail('<script>alert(1)</script> Ana', 'https://www.idesie.com/alumni/bolsa-de-empleo/entrar#t=abc');
    expect(m.html).not.toContain('<script>');
    expect(m.text).toContain('15 minutos');
  });
});

describe('bolsa de empleo · ofertas', () => {
  it('valida y limpia lo que llega del CRM', () => {
    const r = offerRowFromBody({ ...base, title: '  BIM Coordinator\u0000 ', applyUrl: 'https://empresa.com/oferta', expiresAt: '2027-01-31T23:59:00+01:00' });
    expect('row' in r && r.row.title).toBe('BIM Coordinator');
    expect('row' in r && r.row.apply_url).toBe('https://empresa.com/oferta');
  });

  it('rechaza enlaces que no son https (javascript:, http:) y datos incompletos', () => {
    expect(offerRowFromBody({ ...base, applyUrl: 'javascript:alert(1)' })).toHaveProperty('error');
    expect(offerRowFromBody({ ...base, applyUrl: 'http://empresa.com' })).toHaveProperty('error');
    expect(offerRowFromBody({ ...base, title: 'x' })).toHaveProperty('error');
    expect(offerRowFromBody({ ...base, modality: 'luna' })).toHaveProperty('error');
    expect(offerRowFromBody({ ...base, status: 'hacked' })).toHaveProperty('error');
    expect(offerRowFromBody(null)).toHaveProperty('error');
  });

  it('solo se ven las publicadas y sin caducar', () => {
    const now = new Date('2026-12-14T10:00:00Z');
    expect(isOfferVisible({ status: 'published', expiresAt: null }, now)).toBe(true);
    expect(isOfferVisible({ status: 'published', expiresAt: '2026-12-13T10:00:00Z' }, now)).toBe(false);
    expect(isOfferVisible({ status: 'draft', expiresAt: null }, now)).toBe(false);
    expect(isOfferVisible({ status: 'closed', expiresAt: null }, now)).toBe(false);
  });
});

describe('bolsa de empleo · personas con acceso', () => {
  it('entiende listas pegadas de Excel o del correo, sin repetir y en minúsculas', () => {
    const { members, invalid } = parseMemberList('Ana@Gmail.com; Ana López\nLuis Pérez <luis@empresa.es>\nana@gmail.com\n\nesto no es un email\nmaria@uni.edu\tMaría');
    expect(members).toEqual([
      { email: 'ana@gmail.com', name: 'Ana López' },
      { email: 'luis@empresa.es', name: 'Luis Pérez' },
      { email: 'maria@uni.edu', name: 'María' },
    ]);
    expect(invalid).toEqual(['esto no es un email']);
  });

  it('normaliza el email del formulario', () => {
    expect(normalizeEmail('  Ana@Gmail.COM ')).toBe('ana@gmail.com');
    expect(normalizeEmail(undefined)).toBe('');
  });
});
