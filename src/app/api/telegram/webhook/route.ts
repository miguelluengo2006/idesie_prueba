import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { agencyOwner } from '@/lib/bookingServer';
import { loadGisella } from '@/lib/gisellaSettingsServer';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { sendTelegram } from '@/lib/telegram';
import { sendHumanMessage } from '@/lib/setter/engine';
import { leadIdFromReply, parseTeamReply } from '@/lib/setter/teamRelay';

/**
 * Lo que el equipo escribe en su grupo de Telegram. Respondiendo a un aviso de un lead:
 *  - texto → sale por WhatsApp a esa persona (y Gisella deja de contestarle)
 *  - /ia → Gisella vuelve a llevar la conversación · /parar → no se le escribe más
 *
 * Seguridad: solo se aceptan avisos con la contraseña TELEGRAM_WEBHOOK_SECRET (cabecera de Telegram)
 * y que vengan del chat del bot de conversaciones (TELEGRAM_TEAM_CHAT_ID).
 * Conexión (una vez): https://api.telegram.org/bot<TELEGRAM_TEAM_BOT_TOKEN>/setWebhook?url=https://www.idesie.com/api/telegram/webhook&secret_token=<SECRET>&allowed_updates=["message"]
 */
export const maxDuration = 30;

function sameSecret(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

export async function POST(req: NextRequest) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
  const got = req.headers.get('x-telegram-bot-api-secret-token') || '';
  if (!secret || !sameSecret(got, secret)) return new NextResponse('Forbidden', { status: 403 });

  const update = await req.json().catch(() => null);
  const msg = update?.message;
  // Solo el grupo del equipo; el resto se ignora (siempre 200, para que Telegram no reintente)
  if (!msg || String(msg.chat?.id) !== String(process.env.TELEGRAM_TEAM_CHAT_ID || '').trim()) return NextResponse.json({ ok: true });

  const command = parseTeamReply(msg.text);
  if (command.kind === 'ignore') return NextResponse.json({ ok: true });
  const leadId = leadIdFromReply(msg.reply_to_message?.text);
  if (!leadId) {
    await sendTelegram('Para contestar a un lead, <b>responde</b> (mantén pulsado → Responder) al aviso de su conversación.', undefined, msg.message_id, 'team');
    return NextResponse.json({ ok: true });
  }

  const owner = await agencyOwner();
  const cfg = owner ? await loadGisella(owner.id) : null;
  const who = String(msg.from?.first_name || 'el equipo').slice(0, 40);
  if (command.kind === 'ai' && !cfg?.chat) {
    await sendTelegram('Gisella está apagada en sus ajustes: contéstale tú respondiendo al aviso.', undefined, msg.message_id, 'team');
    return NextResponse.json({ ok: true });
  }
  if (command.kind === 'ai' || command.kind === 'off') {
    const mode = command.kind;
    const { data: lead } = await supabaseAdmin.from('leads').select('id, notes').eq('id', leadId).maybeSingle();
    if (!lead) {
      await sendTelegram('❌ No encuentro ese lead en el CRM.', undefined, msg.message_id, 'team');
      return NextResponse.json({ ok: true });
    }
    const stamp = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date());
    const line = `[${stamp}] ${who} (Telegram): ${mode === 'ai' ? 'devuelve la conversación a Gisella' : 'no escribir más a este lead'}`;
    await supabaseAdmin
      .from('leads')
      .update({ setter_mode: mode, notes: lead.notes ? `${lead.notes}\n${line}` : line, updated_at: new Date().toISOString() })
      .eq('id', leadId);
    await sendTelegram(mode === 'ai' ? '🤖 Hecho: Gisella vuelve a llevar esta conversación.' : '🔕 Hecho: no se le escribirá más.', undefined, msg.message_id, 'team');
    return NextResponse.json({ ok: true });
  }

  const res = await sendHumanMessage(supabaseAdmin, leadId, command.text);
  await sendTelegram(res.ok ? '✅ Enviado por WhatsApp.' : `❌ No se ha enviado: ${res.error || 'error desconocido'}`, undefined, msg.message_id, 'team');
  return NextResponse.json({ ok: true });
}
