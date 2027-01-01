/** Piezas puras de la pantalla de chats: cómo se lee un mensaje, quién espera y hasta cuándo se le puede contestar. */
import { conversationState, type ConversationLead } from '@/lib/conversation';
import { libraryByName } from '@/lib/waLibrary';

export const TZ = 'Europe/Madrid';
/** Meta deja 24 horas desde su último mensaje; paramos media hora antes para no fallar por minutos (withinServiceWindow). */
export const WINDOW_MS = 23.5 * 3600000;

const MEDIA: Record<string, string> = { image: 'Foto', video: 'Vídeo', audio: 'Audio', document: 'Documento', sticker: 'Sticker', location: 'Ubicación', contacts: 'Contacto', reaction: 'Reacción', unsupported: 'Mensaje que el CRM no sabe leer' };

export interface MessageView { text: string; media: string | null; template: string | null; failed: string | null }

/** Separa lo que se dijo de lo que apunta el sistema: adjunto, nombre de la plantilla y motivo del fallo. */
export function readMessage(m: { body: string; status?: string | null }): MessageView {
  let text = m.body;
  let failed: string | null = null;
  const f = text.match(/\n\n\[No enviado: ([^\]]*)\]$/);
  if (f) { text = text.slice(0, f.index); failed = f[1]; }
  else if (m.status === 'failed') failed = 'no sabemos por qué';
  let template: string | null = null;
  const t = text.match(/\n\n\(plantilla «([^»]+)»\)$/);
  if (t) { text = text.slice(0, t.index); template = libraryByName(t[1])?.label ?? t[1]; }
  let media: string | null = null;
  const a = text.match(/^\[(\w+) sin texto\]\n?/);
  if (a) { text = text.slice(a[0].length); media = MEDIA[a[1]] ?? 'Adjunto'; }
  return { text, media, template, failed };
}

export type Token = { t: 'text' | 'bold'; v: string } | { t: 'link'; v: string; href: string };
/** *Negrita* de WhatsApp y enlaces que se pueden abrir. Nunca HTML: lo escribe gente de fuera. */
export function tokens(text: string): Token[] {
  const out: Token[] = [];
  let at = 0;
  for (const m of text.matchAll(/https?:\/\/[^\s<>"]+[^\s<>".,;:!?)»]|\*[^\s*](?:[^*\n]*[^\s*])?\*/g)) {
    if (m.index > at) out.push({ t: 'text', v: text.slice(at, m.index) });
    out.push(m[0].startsWith('*') ? { t: 'bold', v: m[0].slice(1, -1) } : { t: 'link', v: m[0], href: m[0] });
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push({ t: 'text', v: text.slice(at) });
  return out;
}

const ms = (iso: string | null | undefined) => (iso ? Date.parse(iso) : 0);
/** Hasta cuándo se le puede contestar con texto libre; null si ya ha pasado. */
export const windowEnd = (lastInbound: string | null | undefined, now = Date.now()): number | null => {
  const end = ms(lastInbound) + WINDOW_MS;
  return lastInbound && end > now ? end : null;
};

export const ago = (from: number, now = Date.now()): string => {
  const min = Math.max(0, Math.floor((now - from) / 60000));
  return min < 1 ? 'ahora' : min < 60 ? `${min} min` : min < 48 * 60 ? `${Math.floor(min / 60)} h` : `${Math.floor(min / 1440)} días`;
};

/** Quien espera al equipo: primero a quien antes se le acaba el plazo para contestarle; después, los que ya solo admiten plantilla. */
export function waitingFirst<T extends ConversationLead>(rows: T[], now = Date.now()): T[] {
  return rows
    .filter((l) => conversationState(l, now) === 'needs_team')
    .sort((a, b) => {
      const [x, y] = [windowEnd(a.wa_last_inbound_at, now), windowEnd(b.wa_last_inbound_at, now)];
      if (x && y) return x - y;
      if (x || y) return x ? -1 : 1;
      return ms(b.wa_last?.created_at) - ms(a.wa_last?.created_at);
    });
}
