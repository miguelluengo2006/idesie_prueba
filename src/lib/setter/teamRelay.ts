/**
 * El equipo lleva WhatsApp desde Telegram.
 *
 *  - Avisos al grupo del equipo: cuando Tomás pasa una conversación a una persona y cada mensaje que llega
 *    de un lead cuya conversación lleva el equipo.
 *  - Respuesta: en Telegram se «responde» a ese aviso y el texto sale por WhatsApp desde el número de admisiones.
 *    Comandos (respondiendo al aviso): /ia devuelve la conversación a Tomás · /parar deja de escribir a ese lead.
 *
 * Va por un bot propio, distinto del de avisos: TELEGRAM_TEAM_BOT_TOKEN, TELEGRAM_TEAM_CHAT_ID (el grupo o chat
 * del equipo) y TELEGRAM_WEBHOOK_SECRET (la contraseña que Telegram manda en cada aviso a /api/telegram/webhook).
 */
import { sendTelegram } from '@/lib/telegram';

const esc = (v: unknown) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const clip = (v: string, n: number) => (v.length > n ? `${v.slice(0, n - 1)}…` : v);
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

interface RelayLead {
  id: string;
  name: string;
  phone?: string | null;
}

/** La última línea lleva el id del lead: así, al responder a este mensaje, sabemos a quién va la respuesta. */
function footer(lead: RelayLead): string {
  return `\n\n↩️ Responde a este mensaje para contestarle por WhatsApp · /ia para devolvérselo a Tomás\n🆔 <code>${lead.id}</code>`;
}

export function handoffText(lead: RelayLead, reason: string, lastMessage?: string | null): string {
  const lines = [`🙋 <b>Tomás te pasa una conversación</b>`, `👤 ${esc(lead.name)}${lead.phone ? ` · ${esc(lead.phone)}` : ''}`, `📝 ${esc(clip(reason, 300))}`];
  if (lastMessage) lines.push(`💬 «${esc(clip(lastMessage, 500))}»`);
  return lines.join('\n') + footer(lead);
}

export function inboundText(lead: RelayLead, body: string): string {
  return `💬 <b>${esc(lead.name)}</b>${lead.phone ? ` · ${esc(lead.phone)}` : ''}\n${esc(clip(body, 1500))}` + footer(lead);
}

export function crmButton(site: string) {
  return { label: 'Abrir el CRM', url: `${site.replace(/\/$/, '')}/portal/leads` };
}

export async function notifyHandoff(site: string, lead: RelayLead, reason: string, lastMessage?: string | null): Promise<boolean> {
  return sendTelegram(handoffText(lead, reason, lastMessage), crmButton(site), undefined, 'team');
}

export async function notifyInbound(site: string, lead: RelayLead, body: string): Promise<boolean> {
  return sendTelegram(inboundText(lead, body), crmButton(site), undefined, 'team');
}

/** El id del lead que va en el aviso al que se está respondiendo. */
export function leadIdFromReply(replyText: string | null | undefined): string | null {
  return (replyText || '').match(UUID)?.[0]?.toLowerCase() || null;
}

export type TeamCommand = { kind: 'ai' } | { kind: 'off' } | { kind: 'send'; text: string } | { kind: 'ignore' };

export function parseTeamReply(text: string | null | undefined): TeamCommand {
  const t = (text || '').trim();
  if (!t) return { kind: 'ignore' };
  if (/^\/ia(@\w+)?$/i.test(t)) return { kind: 'ai' };
  if (/^\/parar(@\w+)?$/i.test(t)) return { kind: 'off' };
  if (t.startsWith('/')) return { kind: 'ignore' };
  return { kind: 'send', text: t };
}
