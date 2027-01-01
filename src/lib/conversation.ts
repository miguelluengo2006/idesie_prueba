/**
 * Estado de la conversación de WhatsApp de cada lead, para la lista, la cola «Hoy toca» y la bandeja.
 * Puro (sin red ni base de datos): se prueba en src/lib/__tests__/conversation.test.ts.
 */

import { EXPLORING } from '@/lib/enroll';
import { gisella, teamOnDuty } from '@/lib/gisellaSettings';
import { waRecipient } from '@/lib/phone';

export interface WaLast {
  body: string;
  direction: 'in' | 'out';
  author: 'lead' | 'ai' | 'human' | 'system';
  status?: string | null;
  created_at: string;
}

export interface ConversationLead {
  status: string;
  phone?: string | null;
  setter_mode?: 'ai' | 'human' | 'off' | null;
  contact_attempts?: number | null;
  last_contact_at?: string | null;
  wa_last_inbound_at?: string | null;
  created_at: string;
  wa_last?: WaLast | null;
  wa_count?: number | null;
  answers?: { setter?: Record<string, string>; timeline?: string; wa_done?: string } | null;
}

/**
 * - needs_team: Gisella la ha pasado (o la lleva el equipo) y lo último es un mensaje del lead sin contestar.
 * - awaiting_tomas: lead nuevo de Gisella al que todavía no se ha podido escribir (sin plantilla o sin número).
 * - tomas: la lleva Gisella.
 * - team: la lleva el equipo y está al día.
 * - paused: «No escribir».
 * - none: sin conversación de WhatsApp.
 */
export type ConversationState = 'needs_team' | 'awaiting_tomas' | 'tomas' | 'team' | 'paused' | 'none';

const PENDING_MAX_DAYS = 10;
const OPEN = ['new', 'contacted', 'admission', 'call', 'followup'];

/** ¿Escribe Gisella la primera a quien deja sus datos? ¿Conversa? ¿Salen plantillas? Lo dicen los ajustes del CRM (gisellaSettings.ts). */
export const gisellaStarts = () => gisella().first && gisella().paid;
export const gisellaChats = () => gisella().chat;
export const paidOn = () => gisella().paid;

/**
 * ¿Está el número de admisiones conectado a la API de Meta? Con true se contesta desde el CRM o Telegram.
 * Con false (el número está en la app de WhatsApp del móvil) los botones abren WhatsApp, el recordatorio de la llamada
 * sale por email y desaparecen los chats del CRM; las conversaciones antiguas se siguen viendo en cada ficha.
 */
export const WA_API: boolean = true;

/** ¿Se le puede contestar desde el CRM? Solo si escribió hace menos de 24 h; si no, se le escribe desde el móvil. */
export const canReplyInCrm = (l: { wa_last_inbound_at?: string | null }, now = Date.now()): boolean => WA_API && (paidOn() || (!!l.wa_last_inbound_at && now - Date.parse(l.wa_last_inbound_at) < 24 * 3600000));

export function awaitingTomas(l: ConversationLead, now = Date.now(), starts = gisellaStarts()): boolean {
  if (!starts) return false;
  if (l.setter_mode !== 'ai' || l.status !== 'new') return false;
  // Sin prefijo de país no se le puede escribir: que salga en «Hoy toca» en vez de esperar para siempre
  if (l.phone !== undefined && !waRecipient(l.phone)) return false;
  if (l.answers?.timeline === EXPLORING) return false; // dijo que solo está mirando: no se le escribe
  if ((l.contact_attempts || 0) > 0 || l.last_contact_at || l.wa_last_inbound_at || (l.wa_count || 0) > 0) return false;
  return now - new Date(l.created_at).getTime() <= PENDING_MAX_DAYS * 86400000;
}

export function conversationState(l: ConversationLead, now = Date.now(), chats = gisellaChats(), api = WA_API): ConversationState {
  if (l.setter_mode === 'off') return 'paused';
  if (awaitingTomas(l, now, gisellaStarts())) return 'awaiting_tomas';
  const has = (l.wa_count || 0) > 0 || !!l.wa_last;
  if (!has) return 'none';
  // Si solo contesta cuando el equipo no está, lo que llega en horario le toca al equipo
  const teamTurn = gisella().replyWhen === 'offhours' && l.wa_last?.direction === 'in' && teamOnDuty(now);
  if (chats && l.setter_mode === 'ai' && !teamTurn) return 'tomas';
  // Un «no enviado» de Gisella también es un mensaje sin contestar
  // El equipo ya ha dicho que a eso no hace falta contestar (un «vale, gracias»)
  const done = !!l.answers?.wa_done && !!l.wa_last && Date.parse(l.answers.wa_done) >= Date.parse(l.wa_last.created_at);
  if (api && !done && (l.wa_last?.direction === 'in' || l.wa_last?.status === 'failed') && OPEN.includes(l.status)) return 'needs_team';
  return 'team';
}

export const STATE_LABEL: Record<ConversationState, string> = {
  needs_team: 'Te necesita',
  awaiting_tomas: 'Esperando a Gisella',
  tomas: 'Gisella',
  team: 'Equipo',
  paused: 'Pausado',
  none: 'Sin chat',
};

/** Lo que Gisella ha averiguado (lo guarda con guardar_datos en answers.setter). */
export function tomasFacts(l: ConversationLead): { label: string; value: string }[] {
  const s = l.answers?.setter || {};
  const out: { label: string; value: string }[] = [];
  if (s.titulacion) out.push({ label: 'Perfil', value: s.titulacion });
  if (s.pais) out.push({ label: 'País', value: s.pais });
  if (s.modalidad) out.push({ label: 'Modalidad', value: s.modalidad === 'indeciso' ? 'Aún no lo sabe' : s.modalidad[0].toUpperCase() + s.modalidad.slice(1) });
  if (s.cuando_empezar) out.push({ label: 'Empezar', value: s.cuando_empezar });
  return out;
}

/** Vista previa del último mensaje, con quién lo escribió delante. */
export function lastPreview(l: ConversationLead): string {
  const m = l.wa_last;
  if (!m) return '';
  const who = m.direction === 'in' ? '' : m.author === 'ai' ? 'Gisella: ' : m.author === 'human' ? 'Tú: ' : 'Plantilla: ';
  const body = m.body.replace(/\n\n\[No enviado:[^\]]*\]$/, '').replace(/\s+/g, ' ').trim();
  return `${who}${body}`;
}

/** Orden de la bandeja: primero quien te necesita, luego lo más reciente. */
export function inboxOrder<T extends ConversationLead>(rows: T[], now = Date.now()): T[] {
  const rank = (l: T) => (conversationState(l, now) === 'needs_team' ? 0 : 1);
  const at = (l: T) => new Date(l.wa_last?.created_at || l.created_at).getTime();
  return rows.slice().sort((a, b) => rank(a) - rank(b) || at(b) - at(a));
}
