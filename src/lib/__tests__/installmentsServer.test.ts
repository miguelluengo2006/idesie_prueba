import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ db: {} as Record<string, any[]>, mails: [] as { subject: string }[], tg: [] as string[], mailOk: true, moodle: vi.fn(), moodleOn: false }));

// Base de datos en memoria con lo justo que usa installmentsServer
vi.mock('@/lib/supabaseAdmin', () => {
  let n = 0;
  const from = (table: string) => {
    const rows = () => (h.db[table] ||= []);
    const filters: ((r: any) => boolean)[] = [];
    let op: 'select' | 'update' | 'insert' | 'delete' = 'select';
    let patch: any; let added: any[] = [];
    const run = () => {
      if (op === 'insert') { rows().push(...added); return added; }
      const hit = rows().filter((r) => filters.every((f) => f(r)));
      if (op === 'update') hit.forEach((r) => Object.assign(r, patch));
      if (op === 'delete') h.db[table] = rows().filter((r) => !hit.includes(r));
      return hit.map((r) => (table === 'payment_plans' ? { ...r, plan_installments: (h.db.plan_installments || []).filter((i) => i.plan_id === r.id).map((i) => ({ ...i })) } : { ...r }));
    };
    const add = (f: (r: any) => boolean) => { filters.push(f); return q; };
    const q: any = {
      select: () => q, order: () => q, limit: () => q, not: () => q,
      eq: (c: string, v: any) => add((r) => (c === 'payment_plans.status' ? h.db.payment_plans.find((p) => p.id === r.plan_id)?.status === v : r[c] === v)),
      neq: (c: string, v: any) => add((r) => r[c] !== v), in: (c: string, v: any[]) => add((r) => v.includes(r[c])), is: (c: string, v: any) => add((r) => (r[c] ?? null) === v),
      lt: (c: string, v: any) => add((r) => r[c] < v), lte: (c: string, v: any) => add((r) => r[c] <= v),
      update: (p: any) => { op = 'update'; patch = p; return q; }, delete: () => { op = 'delete'; return q; },
      upsert: () => Promise.resolve({ error: null }),
      insert: (v: any) => { op = 'insert'; added = (Array.isArray(v) ? v : [v]).map((x) => ({ id: `id${++n}`, public_token: 'f'.repeat(64), status: table === 'payment_plans' ? 'active' : 'pending', access: 'not_started', last_notice: 0, log: '', ...x })); return q; },
      single: async () => ({ data: run()[0], error: null }), maybeSingle: async () => ({ data: run()[0] ?? null, error: null }),
      then: (ok: any, ko: any) => Promise.resolve({ data: run(), error: null }).then(ok, ko),
    };
    return q;
  };
  return { supabaseAdmin: { from } };
});
vi.mock('@/lib/leadMailer', () => ({
  resolveLeadMailer: async () => ({ to: 'equipo@example.com' }), mailerFor: (m: any, to: string) => ({ ...m, to }),
  sendLeadMail: async (_m: any, msg: any) => { if (!h.mailOk) throw new Error('caído'); h.mails.push(msg); },
}));
vi.mock('@/lib/telegram', () => ({ sendTelegram: async (t: string) => { h.tg.push(t); return true; } }));
vi.mock('@/lib/moodle', () => ({ moodleConfigured: () => h.moodleOn, setMoodleAccess: (...a: unknown[]) => h.moodle(...a) }));

import { applyPlanAction, claimInstallment, createPlan, processInstallmentFlywireEvent, dueNotices, resolveNotice, runInstallmentNotices } from '../installmentsServer';
import { DEFAULT_SETTINGS, applySettings } from '../gisellaSettings';

const SITE = 'https://x.es';
const at = (day: string, hour = 11) => new Date(`${day}T${String(hour).padStart(2, '0')}:00:00Z`);
const plan = () => h.db.payment_plans[0];
const cuota = (n: number) => h.db.plan_installments.find((i) => i.position === n);
const pay = (n: number, o: Record<string, unknown> = {}) => processInstallmentFlywireEvent({ eventType: 'p', eventDate: 'd', status: 'guaranteed', paymentId: `P${n}`, reference: cuota(n).reference, amountToCents: 21000, currencyTo: 'EUR', ...o }, {}, SITE);

beforeEach(async () => {
  applySettings({ ...DEFAULT_SETTINGS, manual: false });
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(at('2027-01-10'));
  Object.assign(h, { db: {}, mails: [], tg: [], mailOk: true, moodleOn: false });
  h.moodle.mockReset().mockResolvedValue(undefined);
  delete process.env.INSTALLMENTS_AUTO_ACCESS;
  const r = await createPlan('own', { firstName: 'Ana', lastName: 'Ruiz', email: 'Ana@Example.com', phone: '', totalEur: 2100, count: 10, firstDue: '2027-01-10' }, 'yo', SITE);
  expect(r).toMatchObject({ ok: true, emailed: true });
});

const day = async (d: string) => { vi.setSystemTime(at(d)); return runInstallmentNotices(SITE, at(d)); };

describe('plan de cuotas', () => {
  it('no repite el aviso el día del alta y respeta el horario', async () => {
    expect(await runInstallmentNotices(SITE, at('2027-01-10'))).toEqual({ sent: 0, closed: 0 });
    expect(await runInstallmentNotices(SITE, at('2027-01-13', 3))).toEqual({ sent: 0, closed: 0 });
  });

  it('recorre los avisos una sola vez cada uno y sin conexión solo avisa al equipo', async () => {
    await pay(1); await applyPlanAction('own', plan().id, 'open_access', {}, 'yo', SITE);
    h.mails.length = 0; h.tg.length = 0;
    for (const d of ['2027-02-07', '2027-02-07', '2027-02-10', '2027-02-13', '2027-02-14', '2027-02-17', '2027-02-20', '2027-02-21']) await day(d);
    expect(h.mails.map((m) => m.subject.split(' ')[0])).toEqual(['El', 'Hoy', 'No', 'Último']);
    expect(h.tg).toHaveLength(1);
    expect(h.tg[0]).toContain('Toca cerrar el acceso');
    expect(plan().access).toBe('open');
  });

  it('con el cierre automático suspende y reabre al pagar', async () => {
    h.moodleOn = true; process.env.INSTALLMENTS_AUTO_ACCESS = 'on';
    await pay(1);
    expect(plan().access).toBe('open');
    expect(await day('2027-02-20')).toMatchObject({ closed: 1 });
    expect(h.moodle).toHaveBeenLastCalledWith('ana@example.com', false);
    expect(plan().access).toBe('closed');
    await pay(2);
    expect(plan().access).toBe('open');
  });

  it('si Moodle falla no dice que está cerrado', async () => {
    await pay(1); plan().access = 'open';
    h.moodleOn = true; process.env.INSTALLMENTS_AUTO_ACCESS = 'on'; h.moodle.mockRejectedValue(new Error('caído'));
    await day('2027-02-20');
    expect(plan().access).toBe('open');
    expect(h.tg.at(-1)).toContain('No se ha podido cerrar');
  });

  it('«Ya he pagado» frena el cierre y solo vale una vez', async () => {
    await claimInstallment(plan().public_token);
    expect(cuota(1).status).toBe('claimed');
    h.tg.length = 0;
    await day('2027-01-25');
    expect(h.tg).toHaveLength(0);
    await applyPlanAction('own', plan().id, 'reject_claim', { installmentId: cuota(1).id }, 'yo', SITE);
    expect(await claimInstallment(plan().public_token)).toMatchObject({ ok: false, status: 409 });
  });

  it('dar más días vuelve a avisar antes de la nueva fecha', async () => {
    await pay(1); plan().access = 'open';
    await day('2027-02-20');
    expect(await applyPlanAction('own', plan().id, 'extend', { installmentId: cuota(2).id, until: '2027-02-19' }, 'yo', SITE)).toMatchObject({ ok: false });
    expect(await applyPlanAction('own', plan().id, 'extend', { installmentId: cuota(2).id, until: '2027-02-28' }, 'yo', SITE)).toEqual({ ok: true });
    h.mails.length = 0;
    await day('2027-02-21'); expect(h.mails).toHaveLength(0);
    await day('2027-02-25'); expect(h.mails[0].subject).toContain('Último aviso');
  });

  it('un importe distinto no marca pagada; un aviso repetido no manda dos recibos', async () => {
    expect(await pay(1, { amountToCents: 100 })).toBe('amount_mismatch');
    expect(cuota(1).status).toBe('pending');
    h.mails.length = 0;
    expect(await pay(1)).toBe('paid'); expect(await pay(1)).toBe('status_updated');
    expect(h.mails).toHaveLength(1);
    expect(await pay(1, { paymentId: 'OTRO' })).toBe('ignored');
    expect(h.tg.at(-1)).toContain('duplicado');
  });

  it('una devolución vuelve a dejarla pendiente', async () => {
    await pay(1); await pay(1, { status: 'reversed' });
    expect(cuota(1).status).toBe('pending');
  });

  it('si el correo falla lo reintenta', async () => {
    await pay(1); h.mails.length = 0; h.mailOk = false;
    await day('2027-02-07'); expect(cuota(2).last_notice).toBe(0);
    h.mailOk = true; await day('2027-02-07'); expect(h.mails).toHaveLength(1);
  });

  it('otro propietario no puede tocar el plan y al pagarlo todo se completa', async () => {
    expect(await applyPlanAction('otro', plan().id, 'cancel', {}, 'x', SITE)).toMatchObject({ status: 404 });
    for (let n = 1; n <= 10; n++) await pay(n);
    expect(plan().status).toBe('completed');
  });
});

describe('avisos a mano', () => {
  it('no sale ninguno solo; se envía una vez y, si falla el correo, sigue pendiente', async () => {
    applySettings(null);
    h.mails.length = 0;
    vi.setSystemTime(at('2027-01-14'));
    expect(await runInstallmentNotices(SITE)).toEqual({ sent: 0, closed: 0 });
    const [d] = await dueNotices('own', SITE);
    expect(d.mail.subject).toContain('No hemos recibido');
    const mail = { subject: 'Tu cuota', text: 'Hola', html: '<p>Hola</p>' };
    h.mailOk = false;
    expect(await resolveNotice('own', d.installment.id, d.installment.lastNotice, mail, SITE)).toBe('failed');
    h.mailOk = true;
    expect(await resolveNotice('otro', d.installment.id, d.installment.lastNotice, mail, SITE)).toBe('changed');
    expect(await resolveNotice('own', d.installment.id, d.installment.lastNotice, mail, SITE)).toBe('ok');
    expect(await resolveNotice('own', d.installment.id, d.installment.lastNotice, mail, SITE)).toBe('changed');
    expect(h.mails.map((m) => m.subject)).toEqual(['Tu cuota']);
    expect(await dueNotices('own', SITE)).toHaveLength(0);
  });
  it('a mano nunca se cierra el acceso solo: se avisa al equipo', async () => {
    applySettings(null);
    process.env.INSTALLMENTS_AUTO_ACCESS = 'on';
    h.moodleOn = true;
    plan().access = 'open';
    vi.setSystemTime(at('2027-01-20'));
    expect((await runInstallmentNotices(SITE)).closed).toBe(0);
    expect(h.moodle).not.toHaveBeenCalled();
    expect(h.tg.at(-1)).toContain('Toca cerrar el acceso');
  });
});
