/**
 * Toda la configuración de Gisella, tal como está funcionando ahora, para enseñarla en el CRM (/portal/gisella).
 * Sale de las mismas constantes y del mismo guion que usa el motor: si cambian allí, cambia aquí. No incluye claves.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { TOMAS_CHATS, TOMAS_STARTS } from '@/lib/conversation';
import { SETTER_MODEL, buildSystemPrompt, currentOnlinePrice, sharedLinks } from '@/lib/setter/brain';
import { DISCARD_AFTER_DAYS, FOLLOWUP_DAYS, NOTICE_AFTER_MIN, NUDGE_AFTER_H, QUIET_HOURS, REMINDER_WINDOW_H, setterEnabled } from '@/lib/setter/engine';
import { setterKnowledge } from '@/lib/setter/knowledge';
import { approvedLessons } from '@/lib/setter/lessons';
import { whatsappConfigured } from '@/lib/whatsappCloud';

export interface GisellaConfig {
  active: boolean;
  checks: { label: string; ok: boolean; detail: string }[];
  timing: { when: string; what: string }[];
  can: string[];
  price: string | null;
  links: { what: string; url: string }[];
  script: { title: string; body: string }[];
}

/** Dónde empieza cada parte del guion y cómo se llama en el CRM. */
const PARTS: [marker: string, title: string][] = [
  ['Tu trabajo es vender', 'Su objetivo'],
  ['Cuál es el paso para cada uno:', 'A qué paso lleva a cada persona'],
  ['Cómo llevas la conversación:', 'Cómo lleva la conversación'],
  ['Enlaces que puedes compartir.', 'Cómo comparte enlaces'],
  ['Tono:', 'Cómo habla'],
  ['Reglas que no puedes romper:', 'Lo que nunca hace'],
  ['CRM: usa', 'Qué apunta en el CRM'],
  ['Memoria:', 'Qué recuerda de cada persona'],
  ['Tu respuesta final es', 'Qué envía'],
  ['# Información oficial de IDESIE', 'Todo lo que sabe de IDESIE'],
];

/** Parte el guion en trozos con título sin perder nada: unidos otra vez dan el texto completo. */
export function scriptParts(prompt: string): { title: string; body: string }[] {
  const cuts = PARTS.map(([m, title]) => ({ title, at: prompt.indexOf(`\n${m}`) })).filter((c) => c.at >= 0).sort((a, b) => a.at - b.at);
  const all = [{ title: 'Quién es', at: 0 }, ...cuts];
  return all.map((c, i) => ({ title: c.title, body: prompt.slice(c.at, all[i + 1]?.at ?? prompt.length).trim() })).filter((p) => p.body);
}

const env = (k: string) => process.env[k]?.trim() || '';

export async function gisellaConfig(supabase: SupabaseClient, ownerId: string, site: string): Promise<GisellaConfig> {
  const [price, lessons] = await Promise.all([currentOnlinePrice(supabase), approvedLessons(supabase, ownerId)]);
  const template = (k: string, label: string, missing: string) => ({ label, ok: !!env(k), detail: env(k) ? `Plantilla «${env(k)}»` : missing });
  const min = (h: number) => (h < 1 ? `${Math.round(h * 60)} minutos` : `${h} horas`);
  return {
    active: TOMAS_CHATS && setterEnabled(),
    checks: [
      { label: 'WhatsApp de admisiones', ok: whatsappConfigured(), detail: whatsappConfigured() ? 'Conectado' : 'Falta conectarlo en Vercel' },
      { label: 'Inteligencia artificial', ok: !!env('ANTHROPIC_API_KEY'), detail: env('ANTHROPIC_API_KEY') ? `Modelo ${SETTER_MODEL()}` : 'Falta la clave de Claude en Vercel' },
      template('WHATSAPP_TEMPLATE_FIRST', 'Primer mensaje', 'Sin plantilla: solo contesta a quien escribe primero'),
      template('WHATSAPP_TEMPLATE_FOLLOWUP', 'Mensaje de seguimiento', 'Sin plantilla: no se envía'),
      template('WHATSAPP_TEMPLATE_REMINDER', 'Recordatorio de la llamada', 'Sin plantilla: solo se envía si ha escrito en las últimas 24 h'),
      template('WHATSAPP_TEMPLATE_REMINDER_MEET', 'Recordatorio con videollamada', 'Sin plantilla: usa el recordatorio normal'),
    ],
    timing: [
      { when: 'Alguien escribe', what: 'Contesta en unos segundos, a cualquier hora.' },
      ...(TOMAS_STARTS ? [{ when: 'Alguien deja sus datos y no reserva', what: `Le escribe a partir de ${NOTICE_AFTER_MIN} minutos después (lo comprueba cada hora). No escribe a quien dijo que solo está explorando.` }] : []),
      { when: `Se queda callado ${NUDGE_AFTER_H} horas`, what: 'Retoma la conversación una vez, si ha escrito en el último día.' },
      { when: `${FOLLOWUP_DAYS[0]} día sin respuesta`, what: 'Si nunca llegó a contestar, le manda el mensaje de seguimiento, una sola vez.' },
      { when: `${DISCARD_AFTER_DAYS} días más sin respuesta`, what: 'Pasa a Descartados. Si vuelve a escribir, se reabre solo.' },
      { when: 'Tiene una llamada reservada', what: `Le recuerda la llamada entre ${min(REMINDER_WINDOW_H.to)} y ${min(REMINDER_WINDOW_H.from)} antes. No le insiste con nada más.` },
      { when: 'De noche', what: `No empieza conversaciones ni hace seguimientos de ${QUIET_HOURS.from}:00 a ${QUIET_HOURS.to}:00, en la hora de su país.` },
    ],
    can: [
      'Dar el precio y el enlace para reservar el online',
      'Ver los huecos libres y reservar, cambiar o mover la llamada',
      'Compartir los enlaces de la lista',
      'Guardar en la ficha la titulación, el país, la modalidad y cuándo quiere empezar',
      'Mover al lead de etapa o descartarlo si lo pide',
      'Pasarte la conversación, con aviso en Telegram',
    ],
    price,
    links: sharedLinks(site),
    script: scriptParts(buildSystemPrompt(setterKnowledge(), new Date(), { onlinePrice: price, lessons, site })),
  };
}
