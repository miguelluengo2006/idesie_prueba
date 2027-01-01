import { NextRequest, NextResponse, after } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { parseInbound, parseStatuses, validSignature } from '@/lib/whatsappCloud';
import { agencyOwner } from '@/lib/bookingServer';
import { recordInbound, recordStatus, replyIfAi, noteNoReply } from '@/lib/setter/engine';
import { answersNow } from '@/lib/gisellaSettings';
import { loadGisella } from '@/lib/gisellaSettingsServer';
import { notifyInbound, notifyNewWhatsappLead } from '@/lib/setter/teamRelay';

/**
 * Webhook de la API de WhatsApp Business (Meta → Configuración de la app → WhatsApp → Webhook).
 * URL: https://www.idesie.com/api/whatsapp/webhook · token de verificación: WHATSAPP_VERIFY_TOKEN · campo: messages.
 */
export const maxDuration = 60;

// Meta comprueba la URL al configurarla
export function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const verify = process.env.WHATSAPP_VERIFY_TOKEN?.trim();
  if (verify && p.get('hub.mode') === 'subscribe' && p.get('hub.verify_token') === verify) {
    return new NextResponse(p.get('hub.challenge') || '', { status: 200 });
  }
  return new NextResponse('Forbidden', { status: 403 });
}

export async function POST(req: NextRequest) {
  const raw = await req.text();
  // Solo avisos firmados por Meta con el secreto de la app
  if (!validSignature(raw, req.headers.get('x-hub-signature-256'))) {
    return new NextResponse('Invalid signature', { status: 401 });
  }
  let payload: any;
  try {
    payload = JSON.parse(raw);
  } catch {
    return NextResponse.json({ ok: true });
  }
  for (const s of parseStatuses(payload)) await recordStatus(supabaseAdmin, s).catch((e) => console.error('whatsapp: estado de entrega', e));
  const messages = parseInbound(payload);
  if (!messages.length) return NextResponse.json({ ok: true });

  const owner = await agencyOwner();
  if (!owner) return NextResponse.json({ ok: true });
  const siteOrigin = process.env.NEXT_PUBLIC_SITE_URL?.replace(/^http:\/\/idesie\.com/, 'https://www.idesie.com') || new URL(req.url).origin;

  // Se guarda ya (Meta espera un 200 rápido) y la IA contesta después, con unos segundos de margen
  // por si la persona está escribiendo varios mensajes seguidos.
  const aiNow = answersNow(await loadGisella(owner.id));
  const toAnswer: { leadId: string; waId: string }[] = [];
  const toTeam: { lead: { id: string; name: string; phone: string | null }; body: string }[] = [];
  const newLeads: { lead: { id: string; name: string; phone: string | null }; body: string; ai: boolean }[] = [];
  for (const m of messages) {
    const r = await recordInbound(supabaseAdmin, owner.id, m);
    if (!r) continue;
    if (r.created) newLeads.push({ lead: { id: r.lead.id, name: r.lead.name, phone: r.lead.phone }, body: m.text, ai: aiNow && r.lead.setter_mode === 'ai' });
    // Si la conversación la lleva el equipo, el mensaje va a su grupo de Telegram; si no, contesta Gisella
    if (!aiNow || r.lead.setter_mode !== 'ai') toTeam.push({ lead: { id: r.lead.id, name: r.lead.name, phone: r.lead.phone }, body: m.text });
    else toAnswer.push({ leadId: r.lead.id, waId: m.waId });
  }
  after(async () => {
    for (const n of newLeads) await notifyNewWhatsappLead(siteOrigin, n.lead, n.body, n.ai).catch(() => false);
    for (const t of toTeam) await notifyInbound(siteOrigin, t.lead, t.body).catch(() => false);
    if (!toAnswer.length) return;
    await new Promise((res) => setTimeout(res, 6000));
    for (const t of toAnswer) {
      try {
        const r = await replyIfAi(supabaseAdmin, t.leadId, t.waId, siteOrigin);
        // Los fallos de envío ya quedan en la conversación; el resto de motivos raros también, para verlos en el CRM
        if (!r.replied && r.reason && ['setter apagado', 'fuera de la ventana de 24 h'].includes(r.reason)) {
          await noteNoReply(supabaseAdmin, t.leadId, r.reason === 'setter apagado' ? 'Gisella está apagada o le falta configuración en Vercel (WhatsApp o clave de Claude).' : r.reason, siteOrigin);
        }
      } catch (e) {
        console.error('setter: no se pudo contestar', e);
        await noteNoReply(supabaseAdmin, t.leadId, e instanceof Error ? e.message : String(e), siteOrigin).catch(() => undefined);
      }
    }
  });
  return NextResponse.json({ ok: true });
}
