import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// ─── Mocks ────────────────────────────────────────────────────────────────────

const { state, mockSupabaseAdmin, sendMail, upsertContacts } = vi.hoisted(() => {
  const state = {
    owner: { id: 'owner-1' } as { id: string } | null,
    ownerMail: {} as Record<string, any>,
    insertError: null as null | { code?: string; message: string },
    soldOut: false,
    inserted: null as any,
    /** Leads abiertos recientes (para detectar duplicados) */
    existing: [] as any[],
    updated: null as any,
  };

  const mockSupabaseAdmin = {
    from: vi.fn((table: string) => {
      if (table === 'profiles') {
        const chain: any = {
          select: () => chain,
          order: () => chain,
          limit: () => chain,
          eq: () => chain,
          // the owner lookup and the mailer lookup both read profiles
          maybeSingle: async () => ({ data: state.owner ? { ...state.owner, ...state.ownerMail } : null }),
        };
        return chain;
      }
      // leads
      const recent: any = {
        select: () => recent,
        eq: () => recent,
        neq: () => recent,
        gte: () => recent,
        order: () => recent,
        limit: async () => ({ data: state.existing }),
      };
      return {
        select: recent.select,
        update: (row: any) => {
          state.updated = row;
          return { eq: async () => ({ error: null }) };
        },
        insert: (row: any) => {
          state.inserted = row;
          return {
            select: () => ({
              single: async () => ({
                data: state.insertError ? null : { id: 'lead-1' },
                error: state.insertError,
              }),
            }),
          };
        },
      };
    }),
  };

  return { state, mockSupabaseAdmin, sendMail: vi.fn().mockResolvedValue({}), upsertContacts: vi.fn().mockResolvedValue({ created: 1, updated: 0, invalid: 0 }) };
});

vi.mock('@/lib/supabaseAdmin', () => ({ supabaseAdmin: mockSupabaseAdmin }));
vi.mock('@/lib/crmServer', () => ({ upsertContacts }));
vi.mock('@/lib/packs', async (orig) => {
  const actual: any = await orig();
  return { ...actual, welcomeSpots: () => ({ ...actual.welcomeSpots(), soldOut: state.soldOut }) };
});
vi.mock('@/lib/encryption', () => ({ decrypt: (v: string) => v.replace('enc:', '') }));

import { POST } from '../route';

// ─── Helpers ──────────────────────────────────────────────────────────────────

let ipCounter = 0;

/** Every request gets its own IP so the in-memory rate limiter never interferes. */
function post(body: any): Promise<Response> {
  ipCounter += 1;
  const req = new Request('http://localhost/api/public/contact', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-forwarded-for': `10.0.0.${ipCounter}` },
    body: JSON.stringify(body),
  });
  return POST(req as any) as Promise<Response>;
}

beforeEach(() => {
  state.owner = { id: 'owner-1' };
  state.ownerMail = {};
  state.soldOut = false;
  state.insertError = null;
  state.inserted = null;
  state.existing = [];
  state.updated = null;
  sendMail.mockClear();
  upsertContacts.mockClear();
  upsertContacts.mockResolvedValue({ created: 1, updated: 0, invalid: 0 });
  delete process.env.ADMIN_EMAIL;
  delete process.env.LEAD_NOTIFY_EMAIL;
  delete process.env.RESEND_API_KEY;
  delete process.env.RESEND_FROM;
  // Lo que se manda a Resend queda en `sendMail` con el mismo formato que usan las aserciones
  vi.stubGlobal('fetch', async (_url: string, init: any) => {
    const b = JSON.parse(init.body);
    await sendMail({ ...b, to: b.to.join(', '), replyTo: b.reply_to });
    return { ok: true, json: async () => ({ id: 'e1' }) };
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

// ─── Booked call ──────────────────────────────────────────────────────────────

describe('POST /api/public/contact — llamada (el hueco se elige después en el calendario propio)', () => {
  const call = () => ({
    kind: 'call',
    name: 'Laura Pérez',
    email: 'laura@empresa.com',
    phone: '+34 600 111 222',
    company: 'Marea',
    answers: { needs: ['Máster BIM'], budget: 'Sin definir', timeline: 'Lo antes posible' },
  });

  it('stores the call as a lead attached to the agency owner', async () => {
    const res = await post(call());
    expect(res.status).toBe(200);
    expect(state.inserted).toMatchObject({
      owner_id: 'owner-1',
      kind: 'call',
      source: 'website',
      email: 'laura@empresa.com',
      phone: '+34 600 111 222',
      answers: { needs: ['Máster BIM'], budget: 'Sin definir', timeline: 'Lo antes posible' },
    });
    // Sin franja todavía: el día y la hora se eligen después
    expect(state.inserted.call_at).toBeUndefined();
    expect((await res.json()).id).toBe('lead-1');
  });

  it('requires a valid email and phone', async () => {
    expect((await post({ ...call(), email: 'nope' })).status).toBe(400);
    expect((await post({ ...call(), phone: '' })).status).toBe(400);
    expect(state.inserted).toBeNull();
  });

  it('no exige día ni hora', async () => {
    expect((await post({ ...call(), date: '2020-01-01', time: '03:33' })).status).toBe(200);
    expect(state.inserted.call_at).toBeUndefined();
  });

  it('answers 503 when there is no agency owner yet', async () => {
    state.owner = null;
    expect((await post(call())).status).toBe(503);
  });

  it('drops answers that are not among the offered options', async () => {
    await post({ ...call(), answers: { needs: ['<script>'], budget: 'x', timeline: 'y' } });
    expect(state.inserted.answers).toEqual({ needs: [], budget: '', timeline: '' });
  });
});

// ─── Landing lead ─────────────────────────────────────────────────────────────

describe('POST /api/public/contact — landing lead', () => {
  const lead = () => ({
    source: 'landing',
    kind: 'proposal',
    name: 'Ana',
    phone: '+34 600 000 000',
    company: 'Tienda online',
    message: 'Influencer IA',
    utm: { utm_source: 'facebook', utm_campaign: 'otoño', fbclid: 'abc123', evil: 'ignored' },
  });

  it('saves WhatsApp-first leads without an email, with ad attribution', async () => {
    const res = await post(lead());
    expect(res.status).toBe(200);
    expect(state.inserted).toMatchObject({
      owner_id: 'owner-1',
      source: 'landing',
      kind: 'proposal',
      name: 'Ana',
      email: '',
      phone: '+34 600 000 000',
      company: 'Tienda online',
      message: 'Influencer IA',
    });
    // only known attribution keys survive
    expect(state.inserted.answers).toEqual({ utm: { utm_source: 'facebook', utm_campaign: 'otoño', fbclid: 'abc123' } });
  });

  it('uses a readable placeholder when "¿Qué te interesa?" is empty', async () => {
    await post({ ...lead(), message: '' });
    expect(state.inserted.message).toBe('Sin comentarios adicionales.');
  });

  it('stores no answers for organic visits', async () => {
    await post({ ...lead(), utm: undefined });
    expect(state.inserted.answers).toBeNull();
  });

  it('requires a valid WhatsApp number and a name', async () => {
    expect((await post({ ...lead(), phone: '' })).status).toBe(400);
    expect((await post({ ...lead(), phone: 'abc' })).status).toBe(400);
    expect((await post({ ...lead(), name: '' })).status).toBe(400);
    expect(state.inserted).toBeNull();
  });

  it('accepts an email when given, but rejects a malformed one', async () => {
    expect((await post({ ...lead(), email: 'ana@tienda.es' })).status).toBe(200);
    expect(state.inserted.email).toBe('ana@tienda.es');
    expect((await post({ ...lead(), email: 'no-es-un-email' })).status).toBe(400);
  });

  it('silently ignores submissions that fill the honeypot', async () => {
    const res = await post({ ...lead(), website: 'http://spam.example' });
    expect(res.status).toBe(200);
    expect(state.inserted).toBeNull();
  });

  it('guarda la modalidad elegida en la landing del máster como "needs", junto a la atribución', async () => {
    const res = await post({ ...lead(), email: 'ana@tienda.es', interest: 'Máster BIM Online', page: '/landing', message: 'Inscripción desde la landing: Máster BIM Online.' });
    expect(res.status).toBe(200);
    expect(state.inserted.answers).toEqual({
      needs: ['Máster BIM Online'],
      budget: '',
      timeline: '',
      utm: { utm_source: 'facebook', utm_campaign: 'otoño', fbclid: 'abc123' },
      waitlist: 'online',
    });
    expect(state.inserted.message).toBe('Inscripción desde la landing: Máster BIM Online.\n\nOrigen: /landing');
  });

  // El máster online aún no está abierto (onlineStatus.ts)
  it('quien pide el online entra en la lista de espera, sin tarea para hoy; el presencial, como siempre', async () => {
    await post({ ...lead(), interest: 'Máster BIM Online' });
    expect(state.inserted).toMatchObject({ status: 'followup', next_action_at: null });
    await post({ ...lead(), interest: 'Máster BIM Presencial (Madrid)' });
    expect(state.inserted.status).toBeUndefined();
    expect(state.inserted.next_action_at).toBeTruthy();
    expect(state.inserted.answers.waitlist).toBeUndefined();
  });
  it('si ya hablaba del presencial, apuntarse al online no le saca de su seguimiento', async () => {
    const before = { id: 'x', email: 'ana@tienda.es', phone: null, notes: null, status: 'contacted' };
    state.existing = [{ ...before, answers: { needs: ['Máster BIM Presencial (Madrid)'] } }];
    await post({ ...lead(), email: 'ana@tienda.es', interest: 'Máster BIM Online' });
    expect(state.updated.notes).toContain('lista de espera del online');
    expect(state.updated.answers?.waitlist).toBeUndefined();
    state.existing = [{ ...before, answers: { needs: ['Máster BIM Online'] } }];
    await post({ ...lead(), email: 'ana@tienda.es', interest: 'Máster BIM Online' });
    expect(state.updated.answers.waitlist).toBe('online');
    // Y si luego pide el presencial, sale de la lista
    state.existing = [{ ...before, status: 'followup', answers: { needs: ['Máster BIM Online'], waitlist: 'online' } }];
    await post({ ...lead(), email: 'ana@tienda.es', interest: 'Máster BIM Presencial (Madrid)' });
    expect(state.updated).toMatchObject({ status: 'new', answers: { needs: ['Máster BIM Presencial (Madrid)'] } });
    expect(state.updated.answers.waitlist).toBeUndefined();
    state.existing = [];
  });

  it('formulario por pasos: guarda solo respuestas de la lista', async () => {
    await post({ ...lead(), email: 'ana@tienda.es', interest: 'Máster BIM Online', page: '/landing', message: 'Inscripción.', quiz: { timeline: 'Lo antes posible', goal: '<script>', otra: 'x' } });
    expect(state.inserted.answers.quiz).toEqual({ timeline: 'Lo antes posible' });
    expect(state.inserted.answers.timeline).toBe('Lo antes posible');
    expect(state.inserted.message).toBe('Inscripción.\nEmpezar: Lo antes posible\n\nOrigen: /landing');
  });

  it('guarda la modalidad aunque la visita no venga de un anuncio', async () => {
    await post({ ...lead(), utm: undefined, interest: 'Máster BIM Presencial (Madrid)' });
    expect(state.inserted.answers).toEqual({ needs: ['Máster BIM Presencial (Madrid)'], budget: '', timeline: '' });
  });

  it('does not let the website form skip the email by claiming source=landing on a call', async () => {
    const res = await post({ ...lead(), kind: 'call', email: '' });
    expect(res.status).toBe(400);
  });

  it('emails the agency about the lead when Resend is configured', async () => {
    process.env.ADMIN_EMAIL = 'agencia@example.com';
    process.env.RESEND_API_KEY = 're_test';
    await post(lead());
    expect(sendMail).toHaveBeenCalledTimes(1);
    const mail = sendMail.mock.calls[0][0];
    expect(mail.subject).toContain('Nuevo lead de la landing');
    expect(mail.html).toContain('Fuente: facebook');
    expect(mail.text).toContain('utm_source=facebook');
    expect(mail.replyTo).toBeUndefined(); // no email to reply to
  });
});

// ─── Pack de Bienvenida ───────────────────────────────────────────────────────

describe('POST /api/public/contact — Pack de Bienvenida', () => {
  const pack = () => ({
    source: 'landing',
    kind: 'proposal',
    pack: 'welcome',
    name: 'Tienda Luna',
    company: 'Tienda Luna',
    phone: '+34 600 123 123',
    packData: { website: 'https://tiendaluna.es', product: 'Vela de soja', runsAds: 'Sí' },
    utm: { utm_source: 'instagram' },
  });

  it('stores the four form answers plus attribution, and writes a readable message', async () => {
    const res = await post(pack());
    expect(res.status).toBe(200);
    expect(state.inserted).toMatchObject({ source: 'landing', kind: 'proposal', name: 'Tienda Luna', company: 'Tienda Luna', email: '' });
    expect(state.inserted.answers).toEqual({
      pack: { id: 'welcome', website: 'https://tiendaluna.es', product: 'Vela de soja', runs_ads: 'Sí' },
      utm: { utm_source: 'instagram' },
    });
    expect(state.inserted.message).toContain('Pack de Bienvenida (20 € IVA incluido)');
    expect(state.inserted.message).toContain('Web o tienda: https://tiendaluna.es');
    expect(state.inserted.message).toContain('Producto a promocionar: Vela de soja');
    expect(state.inserted.message).toContain('¿Ya hace anuncios en redes?: Sí');
  });

  it.each([
    ['website', { website: '', product: 'x', runsAds: 'No' }],
    ['product', { website: 'https://a.es', product: '', runsAds: 'No' }],
    ['runsAds', { website: 'https://a.es', product: 'x', runsAds: '' }],
    ['runsAds value', { website: 'https://a.es', product: 'x', runsAds: 'quizá' }],
  ])('rejects a missing/invalid %s', async (_label, packData) => {
    expect((await post({ ...pack(), packData })).status).toBe(400);
    expect(state.inserted).toBeNull();
  });

  it('still needs a valid WhatsApp number', async () => {
    expect((await post({ ...pack(), phone: '' })).status).toBe(400);
  });

  it('refuses new orders when the spots are sold out (server-side, even if the page is stale)', async () => {
    state.soldOut = true;
    const res = await post(pack());
    expect(res.status).toBe(409);
    expect((await res.json()).error).toContain('agotado');
    expect(state.inserted).toBeNull();
  });

  it('includes the pack in the notification email', async () => {
    process.env.ADMIN_EMAIL = 'agencia@example.com';
    process.env.RESEND_API_KEY = 're_test';
    await post(pack());
    expect(sendMail.mock.calls[0][0].html).toContain('Pack de Bienvenida');
    expect(sendMail.mock.calls[0][0].html).toContain('Vela de soja');
  });
});

// ─── Email notification routing ───────────────────────────────────────────────

describe('POST /api/public/contact — who gets the notification', () => {
  const lead = { source: 'landing', kind: 'proposal', name: 'Ana', phone: '+34 600 000 000' };

  it('notifies LEAD_NOTIFY_EMAIL from RESEND_FROM when both are set', async () => {
    process.env.RESEND_API_KEY = 're_test';
    process.env.RESEND_FROM = 'IDESIE <info@idesie.com>';
    process.env.LEAD_NOTIFY_EMAIL = 'avisos@idesie.com';
    state.ownerMail = { email: 'duena@agencia.com' };
    await post(lead);
    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(sendMail.mock.calls[0][0]).toMatchObject({ to: 'avisos@idesie.com', from: 'IDESIE <info@idesie.com>' });
  });

  it('falls back to the owner account email without LEAD_NOTIFY_EMAIL', async () => {
    process.env.RESEND_API_KEY = 're_test';
    state.ownerMail = { email: 'duena@agencia.com' };
    await post(lead);
    expect(sendMail.mock.calls[0][0].to).toBe('duena@agencia.com');
  });

  it('still saves the lead when no email is configured at all', async () => {
    const res = await post(lead);
    expect(res.status).toBe(200);
    expect(sendMail).not.toHaveBeenCalled();
    expect(state.inserted).not.toBeNull();
  });

  it('still saves the lead when sending the email fails', async () => {
    process.env.ADMIN_EMAIL = 'env@agencia.com';
    process.env.RESEND_API_KEY = 're_test';
    sendMail.mockRejectedValueOnce(new Error('Resend down'));
    const res = await post(lead);
    expect(res.status).toBe(200);
    expect(state.inserted).not.toBeNull();
  });
});

// ─── Website proposal (legacy) ────────────────────────────────────────────────

describe('POST /api/public/contact — website proposal', () => {
  it('still requires email and message', async () => {
    expect((await post({ name: 'A', message: 'hola' })).status).toBe(400);
    expect((await post({ name: 'A', email: 'a@b.es' })).status).toBe(400);
    const ok = await post({ name: 'A', email: 'a@b.es', message: 'hola' });
    expect(ok.status).toBe(200);
    expect(state.inserted).toMatchObject({ source: 'website', kind: 'proposal', email: 'a@b.es' });
  });

  it('guarda el programa de interés como "needs" y la página de origen en el mensaje', async () => {
    const res = await post({ name: 'A', email: 'a@b.es', message: 'Quiero info', interest: 'Máster en IA aplicada a la Arquitectura', page: '/ia-bim' });
    expect(res.status).toBe(200);
    expect(state.inserted.answers).toEqual({ needs: ['Máster en IA aplicada a la Arquitectura'], budget: '', timeline: '' });
    expect(state.inserted.message).toBe('Quiero info\n\nOrigen: /ia-bim');
  });

  it('ignora una página de origen que no sea una ruta interna y no guarda answers sin programa', async () => {
    const res = await post({ name: 'A', email: 'a@b.es', message: 'hola', page: 'https://evil.example/x' });
    expect(res.status).toBe(200);
    expect(state.inserted.answers).toBeNull();
    expect(state.inserted.message).toBe('hola');
  });
});


// ─── CRM: el lead pasa a Contactos ────────────────────────────────────────────

describe('POST /api/public/contact — contacto en el CRM', () => {
  const proposal = (extra: Record<string, unknown> = {}) => ({
    name: 'Laura Pérez',
    email: 'laura@empresa.com',
    phone: '+34 600 111 222',
    company: 'Marea',
    message: 'Quiero información del Máster BIM',
    ...extra,
  });

  it('crea el contacto sin suscribirlo si no marca la casilla de novedades', async () => {
    const res = await post(proposal());
    expect(res.status).toBe(200);
    expect(upsertContacts).toHaveBeenCalledTimes(1);
    const [, ownerId, items, opts] = upsertContacts.mock.calls[0];
    expect(ownerId).toBe('owner-1');
    expect(items).toEqual([{ email: 'laura@empresa.com', name: 'Laura Pérez', phone: '+34 600 111 222', company: 'Marea' }]);
    expect(opts).toMatchObject({ source: 'web', consent: false, extraTags: ['Lead'] });
  });

  it('lo suscribe solo si marketing es exactamente true', async () => {
    await post(proposal({ marketing: true }));
    expect(upsertContacts.mock.calls[0][3]).toMatchObject({ consent: true });
    upsertContacts.mockClear();
    await post(proposal({ marketing: 'true' }));
    expect(upsertContacts.mock.calls[0][3]).toMatchObject({ consent: false });
  });

  it('un fallo al crear el contacto no pierde el lead', async () => {
    upsertContacts.mockRejectedValueOnce(new Error('db caída'));
    const res = await post(proposal());
    expect(res.status).toBe(200);
    expect(state.inserted).toMatchObject({ email: 'laura@empresa.com' });
  });
});


// ─── Duplicados ───────────────────────────────────────────────────────────────

describe('POST /api/public/contact — la misma persona no se duplica', () => {
  const landing = (over: any = {}) => ({ source: 'landing', name: 'Rocío P', phone: '+591 77 123 456', email: 'rocio@mail.com', interest: 'Máster BIM Presencial (Madrid)', page: '/landing', ...over });

  it('si ya hay un lead abierto con su teléfono, lo apunta en ese y no crea otro', async () => {
    state.existing = [{ id: 'old-1', email: '', phone: '+59177123456', notes: 'Nota previa', answers: null, status: 'contacted' }];
    const res = await post(landing({ email: '' }));
    const data = await res.json();
    expect(res.status).toBe(200);
    expect(data.id).toBe('old-1');
    expect(state.inserted).toBeNull();
    expect(state.updated.notes).toMatch(/^Nota previa\n\[.*\] Se ha vuelto a inscribir \(landing\)/);
    expect(state.updated.next_action_at).toBeTruthy();
  });

  it('reconoce el email sin importar mayúsculas', async () => {
    state.existing = [{ id: 'old-2', email: 'ROCIO@mail.com', phone: null, notes: null, answers: null, status: 'new' }];
    const data = await (await post(landing({ phone: '+34 600 000 001' }))).json();
    expect(data.id).toBe('old-2');
    expect(state.inserted).toBeNull();
  });

  it('una persona nueva entra en la cola de hoy', async () => {
    state.existing = [{ id: 'x', email: 'otra@mail.com', phone: '+34 611 222 333', notes: null, answers: null, status: 'new' }];
    await post(landing());
    expect(state.inserted).toMatchObject({ name: 'Rocío P' });
    expect(state.inserted.next_action_at).toBeTruthy();
  });
});

describe('POST /api/public/contact — origen en todos los formularios', () => {
  it('guarda de dónde viene y desde qué página lo pide, también en «pedir llamada»', async () => {
    const res = await post({
      kind: 'call', name: 'Ana', email: 'ana@x.com', phone: '+54 11 5555 6666',
      answers: { needs: ['Máster BIM'], budget: '', timeline: '' },
      origin: { referrer: 'l.instagram.com', landing: '/masters/mbim', page: '/masters/mbim' },
    });
    expect(res.status).toBe(200);
    expect(state.inserted.answers).toMatchObject({ needs: ['Máster BIM'], origin: { referrer: 'l.instagram.com', landing: '/masters/mbim', page: '/masters/mbim' } });
  });

  it('descarta valores raros del origen', async () => {
    await post({ kind: 'call', name: 'Ana', email: 'ana@x.com', phone: '+34 600 111 222', origin: { referrer: '<script>', landing: 'javascript:x', page: '/ok' } });
    expect(state.inserted.answers.origin).toEqual({ referrer: '', landing: '', page: '/ok' });
  });
});
