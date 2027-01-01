import { describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ hash: null as string | null, tries: 0 }));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock('@/lib/jobBoardServer', () => ({ hashToken: (x: string) => x }));
vi.mock('@/lib/supabaseAdmin', () => ({
  supabaseAdmin: {
    // Como student_password_try: gasta un intento y a partir de 8 no devuelve nada
    rpc: async () => ({ data: h.hash && h.tries < 8 ? (h.tries++, [{ hash: h.hash }]) : [], error: null }),
    from: () => ({ update: (p: any) => ({ eq: async () => { h.tries = p.tries; return { error: null }; } }) }),
  },
}));

import { passwordProblem } from '../studentPassword';
import { checkStudentPassword, hashPassword, verifyPassword } from '../studentPasswordServer';
import { studentMaster } from '../studentMaster';

describe('contraseña del alumno', () => {
  it('rechaza las cortas, las repetidas, las muy usadas y las que copian el email', () => {
    for (const p of ['corta1', 'aaaaaaaaaaaa', 'password123', '1234567890a', 'Idesie2026', 'x'.repeat(200)]) expect(passwordProblem(p), p).toBeTruthy();
    expect(passwordProblem('sara.nieto1', 'sara.nieto@example.com')).toContain('email');
    expect(passwordProblem('tres plantas y un plano')).toBeNull();
    expect(passwordProblem(undefined)).toBeTruthy();
  });
  it('no se guarda tal cual, cada vez sale distinta y solo vale la buena', async () => {
    const [a, b] = await Promise.all([hashPassword('casa azul grande'), hashPassword('casa azul grande')]);
    expect(a).not.toContain('casa');
    expect(a).not.toBe(b);
    expect(await verifyPassword('casa azul grande', a)).toBe(true);
    expect(await verifyPassword('casa azul grandE', a)).toBe(false);
    expect(await verifyPassword('x', 'texto-raro')).toBe(false);
  });
  it('tras 8 fallos no entra ni con la buena; sin cuenta, siempre no', async () => {
    h.hash = await hashPassword('casa azul grande');
    expect(await checkStudentPassword('s', 'casa azul grande')).toBe(true);
    expect(h.tries).toBe(0);
    for (let i = 0; i < 8; i++) expect(await checkStudentPassword('s', 'mala mala mala')).toBe(false);
    expect(await checkStudentPassword('s', 'casa azul grande')).toBe(false);
    expect(await checkStudentPassword(null, 'casa azul grande')).toBe(false);
  }, 20_000); // once cifrados seguidos: con la máquina ocupada pasan de 5 segundos
});

describe('Mi máster', () => {
  it('cada máster enseña lo suyo, sin sueldos, precios ni huecos por rellenar', () => {
    const all = (['mbim', 'mbbe', 'mbim-online'] as const).map(studentMaster);
    expect(all.map((m) => [m.mode, m.modules.length])).toEqual([['Presencial', 10], ['Presencial', 5], ['Online', 9]]);
    for (const m of all) expect(JSON.stringify(m)).not.toMatch(/€|\[FECHA|\[PRECIO/);
  });
});
