import { afterEach, describe, expect, it, vi } from 'vitest';
import { handoffText, inboundText, leadIdFromReply, parseTeamReply } from '@/lib/setter/teamRelay';
import { sendTelegram } from '@/lib/telegram';

const lead = { id: '3f542725-01d6-420a-9fbe-d0187dbbf0fc', name: 'Ana <López>', phone: '+34600000000' };

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.TELEGRAM_BOT_TOKEN;
  delete process.env.TELEGRAM_CHAT_ID;
});

describe('equipo por Telegram', () => {
  it('los avisos llevan el id del lead y escapan el HTML', () => {
    const h = handoffText(lead, 'Quiere pagar ya', 'Quiero reservar mi plaza');
    expect(h).toContain('Tomás te pasa una conversación');
    expect(h).toContain('Ana &lt;López&gt;');
    expect(h).toContain(lead.id);
    expect(leadIdFromReply(inboundText(lead, 'hola'))).toBe(lead.id);
  });

  it('sin aviso al que responder no hay lead', () => {
    expect(leadIdFromReply('un mensaje cualquiera')).toBeNull();
    expect(leadIdFromReply(undefined)).toBeNull();
  });

  it('entiende las respuestas y los comandos', () => {
    expect(parseTeamReply('Hola Ana, te llamo a las 5')).toEqual({ kind: 'send', text: 'Hola Ana, te llamo a las 5' });
    expect(parseTeamReply('/ia')).toEqual({ kind: 'ai' });
    expect(parseTeamReply('/ia@IdesieBot')).toEqual({ kind: 'ai' });
    expect(parseTeamReply('/parar')).toEqual({ kind: 'off' });
    expect(parseTeamReply('/start')).toEqual({ kind: 'ignore' });
    expect(parseTeamReply('   ')).toEqual({ kind: 'ignore' });
  });

  it('la confirmación responde al mensaje del equipo', async () => {
    process.env.TELEGRAM_BOT_TOKEN = 'T';
    process.env.TELEGRAM_CHAT_ID = '-100';
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal('fetch', fetchMock);
    await sendTelegram('✅ Enviado', undefined, 55);
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.reply_parameters).toEqual({ message_id: 55, allow_sending_without_reply: true });
  });
});
