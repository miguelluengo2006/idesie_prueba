/**
 * API oficial de WhatsApp Business (Cloud API de Meta) para el setter con IA.
 *
 * Variables (Vercel → Settings → Environment Variables):
 *  - WHATSAPP_TOKEN            token del usuario del sistema con permiso whatsapp_business_messaging (sensible)
 *  - WHATSAPP_PHONE_NUMBER_ID  id del número conectado (en WhatsApp Manager → Configuración de la API)
 *  - WHATSAPP_APP_SECRET       secreto de la app de Meta, para comprobar que los avisos vienen de Meta (sensible)
 *  - WHATSAPP_VERIFY_TOKEN     texto inventado que se pega también en Meta al configurar el webhook
 *  - WHATSAPP_TEMPLATE_FIRST   nombre de la plantilla aprobada del primer mensaje (p. ej. «primer_contacto_admisiones»)
 *  - WHATSAPP_TEMPLATE_FOLLOWUP nombre de la plantilla aprobada de seguimiento (opcional)
 *  - WHATSAPP_TEMPLATE_LANG    idioma de las plantillas (por defecto «es»)
 * Sin WHATSAPP_TOKEN y WHATSAPP_PHONE_NUMBER_ID no se envía nada.
 */
import { paidOn } from '@/lib/conversation';
import crypto from 'crypto';

export const GRAPH = 'https://graph.facebook.com/v25.0';

export function whatsappConfigured(): boolean {
  return !!(process.env.WHATSAPP_TOKEN?.trim() && process.env.WHATSAPP_PHONE_NUMBER_ID?.trim());
}

/** Número en formato internacional sin «+» (lo que pide WhatsApp). null si no se puede saber el país. */
export { waRecipient } from '@/lib/phone';

/** Firma de Meta en la cabecera X-Hub-Signature-256: sha256=HMAC(appSecret, cuerpo). */
export function validSignature(rawBody: string, header: string | null, appSecret = process.env.WHATSAPP_APP_SECRET || ''): boolean {
  if (!appSecret || !header?.startsWith('sha256=')) return false;
  const expected = crypto.createHmac('sha256', appSecret).update(rawBody, 'utf8').digest('hex');
  const got = header.slice(7);
  if (got.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(got), Buffer.from(expected));
}

interface SendResult {
  ok: boolean;
  id?: string;
  error?: string;
}

export async function send(payload: Record<string, unknown>): Promise<SendResult> {
  if (!whatsappConfigured()) return { ok: false, error: 'WhatsApp no configurado' };
  try {
    const res = await fetch(`${GRAPH}/${process.env.WHATSAPP_PHONE_NUMBER_ID!.trim()}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN!.trim()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', ...payload }),
      signal: AbortSignal.timeout(8000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: data?.error?.message || `HTTP ${res.status}` };
    return { ok: true, id: data?.messages?.[0]?.id };
  } catch (e: any) {
    return { ok: false, error: e?.message || 'Error de red' };
  }
}

/** Texto libre: solo vale dentro de las 24 h siguientes al último mensaje de la persona (norma de WhatsApp). */
export function sendText(to: string, body: string): Promise<SendResult> {
  return send({ to, type: 'text', text: { body: body.slice(0, 4000), preview_url: true } });
}

/** Plantilla aprobada por Meta: la única forma de escribir primero o pasadas 24 h. `params` rellena {{1}}, {{2}}… del cuerpo. */
/** `urlButton`: la parte variable de la URL del primer botón (por ejemplo el código de la sala de Meet). */
export function sendTemplate(to: string, name: string, params: string[] = [], urlButton?: string): Promise<SendResult> {
  // Único punto de salida de las plantillas automáticas: apagadas, no sale ninguna sola (las que elige una persona van por waTemplatesServer)
  if (!paidOn()) return Promise.resolve({ ok: false, error: 'Las plantillas de WhatsApp están apagadas.' });
  const components: any[] = [];
  if (params.length) components.push({ type: 'body', parameters: params.map((text) => ({ type: 'text', text: text.slice(0, 60) })) });
  if (urlButton) components.push({ type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: urlButton.slice(0, 200) }] });
  return send({
    to,
    type: 'template',
    template: {
      name,
      language: { code: process.env.WHATSAPP_TEMPLATE_LANG?.trim() || 'es' },
      ...(components.length ? { components } : {}),
    },
  });
}

/** ¿Sigue abierta la ventana de 24 h para escribir texto libre? */
export function withinServiceWindow(lastInboundAt: string | null | undefined, now = Date.now()): boolean {
  return !!lastInboundAt && now - new Date(lastInboundAt).getTime() < 23.5 * 3600000;
}

export interface InboundMessage {
  waId: string;
  from: string;
  name: string | null;
  text: string;
  timestamp: number;
}

/** Saca los mensajes de texto entrantes del aviso de Meta (ignora estados, reacciones y adjuntos). */
export interface DeliveryStatus { waId: string; status: 'delivered' | 'read' | 'failed'; why?: string }

/** Por qué Meta no ha entregado un mensaje, dicho para el equipo. */
const WHY: Record<number, string> = {
  131026: 'ese número no tiene WhatsApp o no puede recibir el mensaje',
  131047: 'han pasado más de 24 horas desde su último mensaje',
  131049: 'Meta limita los mensajes de marketing que recibe cada persona y este no lo ha entregado. Prueba otro día o por email',
  131050: 'esta persona ha pedido a WhatsApp no recibir mensajes de marketing',
  131042: 'hay un problema con el pago de la cuenta de WhatsApp en Meta',
};

/** Avisos de entrega de lo que hemos enviado. «sent» no dice nada nuevo: ya lo sabemos al enviar. */
export function parseStatuses(payload: any): DeliveryStatus[] {
  const out: DeliveryStatus[] = [];
  for (const entry of payload?.entry || []) for (const change of entry?.changes || []) for (const s of change?.value?.statuses || []) {
    if (typeof s?.id !== 'string' || !['delivered', 'read', 'failed'].includes(s.status)) continue;
    const e = s.errors?.[0];
    out.push({ waId: s.id, status: s.status, ...(s.status === 'failed' ? { why: WHY[Number(e?.code)] || String(e?.error_data?.details || e?.title || 'Meta no lo ha entregado').slice(0, 200) } : {}) });
  }
  return out;
}

export function parseInbound(payload: any): InboundMessage[] {
  const out: InboundMessage[] = [];
  for (const entry of payload?.entry || []) {
    for (const change of entry?.changes || []) {
      const v = change?.value;
      const names = new Map<string, string>((v?.contacts || []).map((c: any) => [c?.wa_id, c?.profile?.name]));
      for (const m of v?.messages || []) {
        let text = '';
        if (m?.type === 'text') text = m.text?.body || '';
        else if (m?.type === 'button') text = m.button?.text || '';
        else if (m?.type === 'interactive') text = m.interactive?.button_reply?.title || m.interactive?.list_reply?.title || '';
        else text = `[${m?.type || 'mensaje'} sin texto]${m?.[m?.type]?.caption ? `\n${m[m.type].caption}` : ''}`;
        if (!m?.id || !m?.from) continue;
        out.push({ waId: m.id, from: String(m.from), name: names.get(m.from) || null, text: text.slice(0, 4000), timestamp: Number(m.timestamp || 0) * 1000 });
      }
    }
  }
  return out;
}
