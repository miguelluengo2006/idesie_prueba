import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const cfg = vi.hoisted(() => ({ chat: false }));
vi.mock('@/lib/bookingServer', () => ({ agencyOwner: async () => ({ id: 'o' }) }));
vi.mock('@/lib/gisellaSettingsServer', () => ({ loadGisella: async () => cfg }));

const sendHumanMessage = vi.fn();
const sendTelegram = vi.fn().mockResolvedValue(true);
const update = vi.fn();
vi.mock('@/lib/setter/engine', () => ({ sendHumanMessage: (...a: unknown[]) => sendHumanMessage(...a) }));
vi.mock('@/lib/telegram', () => ({ sendTelegram: (...a: unknown[]) => sendTelegram(...a) }));
vi.mock('@/lib/supabaseAdmin', () => ({
  supabaseAdmin: {
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { id: 'x', notes: null } }) }) }),
      update: (v: unknown) => ({ eq: async () => update(v) }),
    }),
  },
}));

import { POST } from '../route';

const LEAD = '3f542725-01d6-420a-9fbe-d0187dbbf0fc';
function req(body: unknown, secret = 's3cret') {
  return new Request('https://www.idesie.com/api/telegram/webhook', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-telegram-bot-api-secret-token': secret },
    body: JSON.stringify(body),
  }) as any;
}
const msg = (text: string, extra: Record<string, unknown> = {}) => ({
  message: { message_id: 9, chat: { id: -100 }, from: { first_name: 'Marta' }, text, reply_to_message: { text: `aviso\n🆔 ${LEAD}` }, ...extra },
});

beforeEach(() => {
  process.env.TELEGRAM_WEBHOOK_SECRET = 's3cret';
  process.env.TELEGRAM_TEAM_CHAT_ID = '-100';
});
afterEach(() => {
  vi.clearAllMocks();
  delete process.env.TELEGRAM_WEBHOOK_SECRET;
  delete process.env.TELEGRAM_TEAM_CHAT_ID;
});

describe('POST /api/telegram/webhook', () => {
  it('rechaza sin la contraseña de Telegram', async () => {
    expect((await POST(req(msg('hola'), 'mal'))).status).toBe(403);
    expect(sendHumanMessage).not.toHaveBeenCalled();
  });

  it('ignora mensajes de otros chats', async () => {
    await POST(req({ message: { ...msg('hola').message, chat: { id: 1 } } }));
    expect(sendHumanMessage).not.toHaveBeenCalled();
  });

  it('la respuesta a un aviso sale por WhatsApp a ese lead', async () => {
    sendHumanMessage.mockResolvedValue({ ok: true });
    await POST(req(msg('Hola Ana, te llamo ahora')));
    expect(sendHumanMessage).toHaveBeenCalledWith(expect.anything(), LEAD, 'Hola Ana, te llamo ahora');
    expect(sendTelegram).toHaveBeenCalledWith('✅ Enviado por WhatsApp.', undefined, 9, 'team');
  });

  it('avisa si WhatsApp no deja enviarlo', async () => {
    sendHumanMessage.mockResolvedValue({ ok: false, error: 'Han pasado más de 24 h' });
    await POST(req(msg('Hola')));
    expect(sendTelegram.mock.calls[0][0]).toContain('No se ha enviado: Han pasado más de 24 h');
  });

  it('/ia devuelve la conversación a Gisella solo si está encendida; si no, lo explica', async () => {
    cfg.chat = false;
    await POST(req(msg('/ia')));
    expect(update).not.toHaveBeenCalled();
    expect(sendTelegram.mock.calls[0][0]).toContain('está apagada');
    cfg.chat = true;
    await POST(req(msg('/ia')));
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ setter_mode: 'ai' }));
    expect(sendHumanMessage).not.toHaveBeenCalled();
  });

  it('si no responde a un aviso, explica cómo hacerlo', async () => {
    await POST(req({ message: { message_id: 9, chat: { id: -100 }, text: 'hola' } }));
    expect(sendHumanMessage).not.toHaveBeenCalled();
    expect(sendTelegram.mock.calls[0][0]).toContain('responde');
  });
});
