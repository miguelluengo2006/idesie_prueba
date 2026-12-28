import { afterEach, describe, expect, it, vi } from 'vitest';
import { NOTICE, addMonths, buildSchedule, closeDate, isDay, madridDay, mustClose, noticeFor, validatePlan, type Installment } from '../installments';
import { setMoodleAccess } from '../moodle';
import { accessClosedEmail, noticeEmail, planCreatedEmail } from '../installmentsEmail';

const inst = (o: Partial<Installment> = {}): Installment => ({ id: 'a', position: 1, amountCents: 21000, dueDate: '2027-01-10', extendedTo: null, reference: 'CUO-ABCDEF123456-1', status: 'pending', lastNotice: 0, claimedAt: null, paidAt: null, ...o });

describe('calendario', () => {
  it('reparte 2.100 € en 10 cuotas de 210 €', () => {
    const s = buildSchedule(210000, 10, '2027-01-31');
    expect(s.map((x) => x.amountCents)).toEqual(Array(10).fill(21000));
    expect(s.slice(0, 3).map((x) => x.dueDate)).toEqual(['2027-01-31', '2027-02-28', '2027-03-31']);
  });
  it('los céntimos sueltos van a la primera y la suma cuadra', () => {
    const s = buildSchedule(10000, 3, '2027-01-01');
    expect(s.map((x) => x.amountCents)).toEqual([3334, 3333, 3333]);
  });
  it('cruza el año', () => expect(addMonths('2027-11-30', 3)).toBe('2028-02-29'));
  it('usa el día de Madrid', () => expect(madridDay(new Date('2026-12-28T23:30:00Z'))).toBe('2026-12-29'));
  it('valida fechas', () => { expect(isDay('2027-02-30')).toBe(false); expect(isDay('2027-02-28')).toBe(true); });
});

describe('avisos', () => {
  it.each([
    ['2027-01-06', NOTICE.none], ['2027-01-07', NOTICE.upcoming], ['2027-01-10', NOTICE.due], ['2027-01-12', NOTICE.due],
    ['2027-01-13', NOTICE.late], ['2027-01-16', NOTICE.late], ['2027-01-17', NOTICE.last], ['2027-01-19', NOTICE.last], ['2027-01-20', NOTICE.close],
  ])('%s → %i', (day, kind) => expect(noticeFor(inst(), day)).toBe(kind));
  it('pagada o en revisión no avisa ni cierra', () => {
    for (const status of ['paid', 'claimed', 'cancelled'] as const) expect(mustClose([inst({ status })], '2027-06-01')).toBe(false);
  });
  it('dar más días retrasa el cierre', () => {
    const i = inst({ extendedTo: '2027-01-30' });
    expect(closeDate(i)).toBe('2027-01-30');
    expect(noticeFor(i, '2027-01-22')).toBeLessThan(NOTICE.last);
    expect(noticeFor(i, '2027-01-27')).toBe(NOTICE.last);
    expect(noticeFor(i, '2027-01-30')).toBe(NOTICE.close);
  });
});

describe('validación del plan', () => {
  const ok = { firstName: 'Ana', lastName: '', email: 'ana@example.com', phone: '', totalCents: 210000, count: 10, firstDue: '2027-01-10' };
  it('acepta uno correcto y rechaza lo que no cuadra', () => {
    expect(validatePlan(ok, '2027-01-01')).toBeNull();
    for (const bad of [{ firstName: ' ' }, { email: 'x' }, { totalCents: 0 }, { totalCents: NaN }, { count: 13 }, { count: 0 }, { firstDue: '2026-12-31' }, { firstDue: 'x' }]) expect(validatePlan({ ...ok, ...bad }, '2027-01-01')).toBeTruthy();
  });
});

describe('correos', () => {
  const p = { firstName: '<b>Ana</b>', program: 'Máster BIM Online', count: 10 };
  it('escapan el nombre y no amenazan con cerrar a quien aún no tiene acceso', () => {
    const open = noticeEmail(NOTICE.last, { ...p, access: 'open' }, inst(), 'https://x.es/cuotas/t')!;
    expect(open.html).not.toContain('<b>Ana');
    expect(open.text).toContain('20 de enero de 2027');
    expect(noticeEmail(NOTICE.last, { ...p, access: 'not_started' }, inst(), 'https://x.es')!.text).not.toContain('pausará');
    expect(planCreatedEmail(p, buildSchedule(210000, 10, '2027-01-10'), 'u').text.replace(/\s/g, ' ')).toContain('10 cuotas mensuales de 210 €');
    expect(accessClosedEmail(p, inst(), 'u').text.replace(/\s/g, ' ')).toContain('210 €');
  });
});

describe('Moodle', () => {
  afterEach(() => { vi.unstubAllGlobals(); delete process.env.MOODLE_TOKEN; delete process.env.MOODLE_COURSE_IDS; });
  const setup = (answers: unknown[]) => {
    process.env.MOODLE_TOKEN = 't'; process.env.MOODLE_COURSE_IDS = '7';
    const f = vi.fn(async (_u: string, _i: { body: URLSearchParams }) => ({ ok: true, json: async () => answers.shift() }));
    vi.stubGlobal('fetch', f);
    return f;
  };
  it('suspende y comprueba que el curso ya no está activo', async () => {
    const f = setup([[{ id: 3 }], null, []]);
    await setMoodleAccess('a@b.es', false);
    expect(f.mock.calls[1][1].body.get('enrolments[0][suspend]')).toBe('1');
  });
  it('falla si el curso sigue abierto por otra vía, si no hay cuenta o si Moodle da error', async () => {
    setup([[{ id: 3 }], null, [{ id: 7 }]]);
    await expect(setMoodleAccess('a@b.es', false)).rejects.toThrow('no ha aplicado');
    setup([[]]);
    await expect(setMoodleAccess('a@b.es', false)).rejects.toThrow('No hay ninguna cuenta');
    setup([{ exception: 'x', message: 'Token no válido' }]);
    await expect(setMoodleAccess('a@b.es', true)).rejects.toThrow('Token no válido');
  });
});
