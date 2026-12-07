/**
 * De dónde viene cada solicitud: el sitio desde el que llegó la persona (Instagram, Google, ChatGPT…),
 * la página por la que entró, los datos del anuncio si venía de uno (utm_*, fbclid) y la página desde la que pidió.
 *
 * Se guarda solo durante la visita (sessionStorage), en este navegador, para adjuntarlo al formulario:
 * no se comparte con nadie ni se usa para seguir a la persona entre visitas.
 */

export const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'fbclid'] as const;
const KEY = 'idesie-origin';
/** La landing guardaba aquí la atribución de su anuncio: se sigue leyendo para no perderla. */
const LEGACY_UTM_KEY = 'lx-utm';

export interface Attribution {
  /** Dominio desde el que llegó (instagram.com, google.com…); vacío si entró directo o desde la propia web */
  referrer: string;
  /** Primera página que vio en esta visita */
  landing: string;
  /** Datos del anuncio, si venía de uno */
  utm?: Record<string, string>;
}

const OWN_HOSTS = ['idesie.com', 'www.idesie.com', 'localhost'];

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

/** Se llama al cargar cualquier página: la primera de la visita fija el origen; un anuncio posterior lo actualiza. */
export function captureAttribution() {
  if (typeof window === 'undefined') return;
  try {
    const q = new URLSearchParams(window.location.search);
    const utm: Record<string, string> = {};
    for (const k of UTM_KEYS) {
      const v = q.get(k);
      if (v) utm[k] = v.slice(0, 200);
    }
    const saved = sessionStorage.getItem(KEY);
    if (saved && !Object.keys(utm).length) return;
    const ref = hostOf(document.referrer);
    const external = ref && !OWN_HOSTS.includes(ref) && !OWN_HOSTS.includes(`www.${ref}`) ? ref : '';
    const prev: Attribution | null = saved ? JSON.parse(saved) : null;
    const next: Attribution = {
      referrer: prev?.referrer || external,
      landing: prev?.landing || window.location.pathname,
      ...(Object.keys(utm).length ? { utm } : prev?.utm ? { utm: prev.utm } : {}),
    };
    sessionStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* sin almacenamiento: el formulario sale sin origen, no pasa nada */
  }
}

/** Lo que el formulario adjunta: el origen de la visita y la página desde la que se pide. */
export function readAttribution(): { origin: Attribution & { page: string }; utm?: Record<string, string> } | null {
  if (typeof window === 'undefined') return null;
  try {
    const saved: Attribution | null = JSON.parse(sessionStorage.getItem(KEY) || 'null');
    const legacy: Record<string, string> | undefined = JSON.parse(sessionStorage.getItem(LEGACY_UTM_KEY) || 'null') || undefined;
    const utm = saved?.utm || legacy;
    const origin = { referrer: saved?.referrer || '', landing: saved?.landing || window.location.pathname, page: window.location.pathname, ...(utm ? { utm } : {}) };
    return { origin, ...(utm ? { utm } : {}) };
  } catch {
    return null;
  }
}

/** El origen en palabras del equipo: «Anuncio de Meta», «Instagram (perfil o publicación)», «Google»… */
export function originLabel(o: { referrer?: string | null; utm?: Record<string, string> | null } | null | undefined): string {
  if (!o) return 'Sin dato';
  const utm = o.utm || {};
  const src = (utm.utm_source || '').toLowerCase();
  if (utm.fbclid || ['fb', 'ig', 'an', 'facebook', 'instagram', 'meta'].includes(src)) return 'Anuncio de Meta';
  if (src && src !== 'prueba') return `Campaña: ${utm.utm_source}`;
  const r = (o.referrer || '').toLowerCase();
  if (!r) return 'Directo (enlace guardado, escrito a mano o WhatsApp)';
  if (r.includes('instagram')) return 'Instagram (perfil o publicación)';
  if (r.includes('facebook') || r === 'fb.me') return 'Facebook (página o publicación)';
  if (r.includes('google')) return 'Google';
  if (r.includes('bing') || r.includes('duckduckgo') || r.includes('yahoo') || r.includes('ecosia')) return 'Buscador';
  if (r.includes('chatgpt') || r.includes('openai')) return 'ChatGPT';
  if (r.includes('perplexity')) return 'Perplexity';
  if (r.includes('claude.ai')) return 'Claude';
  if (r.includes('gemini') || r.includes('copilot')) return 'Asistente de IA';
  if (r.includes('linkedin') || r === 'lnkd.in') return 'LinkedIn';
  if (r.includes('youtube')) return 'YouTube';
  if (r.includes('tiktok')) return 'TikTok';
  if (r.includes('whatsapp')) return 'WhatsApp';
  return r;
}
