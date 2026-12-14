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

import { companyOfferFromBody, offerFromRow, publicOffer } from '@/lib/jobBoard';

describe('bolsa de empleo · canal de empresas', () => {
  const now = new Date('2026-12-14T10:00:00Z');
  const ok = {
    company: 'Constructora Ejemplo', cif: 'b-12345678', sector: 'Constructora', web: 'ejemplo.com',
    contactName: 'Laura Gómez', contactEmail: 'RRHH@Ejemplo.com', contactPhone: '+34 600 000 000',
    title: 'BIM Coordinator MEP', location: 'Madrid', modality: 'Híbrida', contract: 'Indefinido', vacancies: 2,
    salary: '32.000 – 38.000 €', expiresAt: '2027-01-31', description: 'Coordinación de modelos MEP en obra de edificación residencial.',
    requirements: '- Revit MEP', profiles: ['BIM Coordinator', 'Inventado', 'BIM Coordinator'], anonymous: true, privacy: true,
  };

  it('acepta una oferta completa, la deja en revisión y limpia los datos', () => {
    const r = companyOfferFromBody(ok, now);
    if (!('row' in r)) throw new Error(r.error);
    expect(r.row).toMatchObject({
      source: 'empresa', status: 'pending', company_cif: 'B12345678', company_web: 'https://ejemplo.com/',
      contact_email: 'rrhh@ejemplo.com', modality: 'hibrido', vacancies: 2, profiles: ['BIM Coordinator'], anonymous: true,
    });
    expect(r.contactEmail).toBe('rrhh@ejemplo.com');
  });

  it('rechaza lo incompleto o manipulado con un mensaje claro', () => {
    const bad: [Record<string, unknown>, RegExp][] = [
      [{ privacy: false }, /privacidad/],
      [{ contactEmail: 'no-es-email' }, /email/],
      [{ cif: '<b>' }, /CIF/],
      [{ sector: 'Hackers' }, /sector/],
      [{ contract: 'Esclavo' }, /contrato/],
      [{ vacancies: 0 }, /vacantes/],
      [{ vacancies: 5000 }, /vacantes/],
      [{ web: 'javascript:alert(1)' }, /web/],
      [{ expiresAt: '2020-01-01' }, /futura/],
      [{ description: 'corta' }, /Describe/],
      [{ modality: 'luna' }, /modalidad/],
    ];
    for (const [patch, msg] of bad) {
      const r = companyOfferFromBody({ ...ok, ...patch }, now);
      expect('error' in r && r.error, JSON.stringify(patch)).toMatch(msg);
    }
  });

  it('a los alumnos nunca les llegan el CIF ni los datos de contacto, y la anónima no muestra el nombre', () => {
    const o = offerFromRow({ id: '1', title: 'X', company: 'Real S.A.', modality: 'presencial', status: 'published', created_at: '', source: 'empresa', anonymous: true, company_cif: 'B1', contact_email: 'a@b.com' });
    const p = publicOffer(o);
    expect(p.company).toBe('Empresa confidencial');
    expect(JSON.stringify(p)).not.toMatch(/B1|a@b\.com|Real S\.A\./);
  });
});
