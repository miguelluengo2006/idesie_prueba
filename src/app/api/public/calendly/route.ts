import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { checkRateLimit } from '@/lib/validation';
import { getClientIp, isBlocked, reportSuspicious } from '@/lib/security';
import { sendCapiEvent } from '@/lib/metaCapi';
import { validLeadToken } from '@/lib/metaCapi';
import { agencyOwner } from '@/lib/bookingServer';
import { bookingLink } from '@/lib/calendly';
import { calendlyConfigured, calendlyUrl, syncInviteeUri } from '@/lib/calendlyServer';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const word = (v: string | null) => (v || '').replace(/[^\w\- áéíóúñÁÉÍÓÚÑ·]/g, '').slice(0, 60) || null;

export const dynamic = 'force-dynamic';
const siteOriginOf = (req: NextRequest) => (process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin).replace(/\/$/, '');

// GET /api/public/calendly?id&t&source&campaign → { url } del widget de Calendly (null si no está conectado).
// Con el enlace firmado del lead, la reserva lleva ya su nombre, email y teléfono, y vuelve a su ficha.
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const owner = calendlyConfigured() ? await agencyOwner() : null;
  const base = owner ? await calendlyUrl(owner.id).catch(() => null) : null;
  if (!base) return NextResponse.json({ url: null });
  const id = q.get('id') || '';
  const lead = UUID_RE.test(id) && validLeadToken(id, q.get('t'))
    ? (await supabaseAdmin.from('leads').select('id, name, email, phone').eq('id', id).maybeSingle()).data
    : null;
  const url = bookingLink(base, { embed: true, source: word(q.get('source')) || 'web', campaign: word(q.get('campaign')), ...(lead ? { leadId: lead.id, name: lead.name, email: lead.email, phone: lead.phone } : {}) });
  return NextResponse.json({ url }, { headers: { 'Cache-Control': lead ? 'private, no-store' : 'public, s-maxage=300, stale-while-revalidate=600' } });
}

// POST /api/public/calendly { invitee, consent?: { marketing }, fbp?, fbc? } — el widget avisa de que alguien acaba de reservar.
// No nos fiamos de lo que manda el navegador: solo de la URI, que se lee en Calendly con nuestro token.
export async function POST(req: NextRequest) {
  const ip = getClientIp(req.headers);
  if (await isBlocked(ip)) return NextResponse.json({ error: 'No disponible' }, { status: 403 });
  if (!checkRateLimit(`calendly:${ip}`, 10, 60 * 1000).allowed) {
    await reportSuspicious({ ip, kind: 'rate_limited', path: req.nextUrl?.pathname, userAgent: req.headers.get('user-agent') });
    return NextResponse.json({ error: 'Demasiados intentos' }, { status: 429 });
  }
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }
  const owner = calendlyConfigured() ? await agencyOwner() : null;
  if (!owner) return NextResponse.json({ error: 'Calendly no está conectado' }, { status: 503 });
  const uri = typeof body?.invitee === 'string' && body.invitee.length <= 300 ? body.invitee : '';
  try {
    const r = await syncInviteeUri(owner.id, uri, siteOriginOf(req));
    if (r.outcome === 'booked' && r.leadId && body?.consent?.marketing === true) {
      const { data: l } = await supabaseAdmin.from('leads').select('email, phone, name, source').eq('id', r.leadId).maybeSingle();
      if (l) {
        await sendCapiEvent({
          eventName: 'Schedule',
          eventId: `call-${r.leadId}`,
          sourceUrl: `${siteOriginOf(req)}${l.source === 'landing' ? '/landing' : '/'}`,
          email: l.email,
          phone: l.phone,
          name: l.name,
          ip,
          userAgent: req.headers.get('user-agent'),
          fbp: typeof body.fbp === 'string' ? body.fbp : null,
          fbc: typeof body.fbc === 'string' ? body.fbc : null,
        }).catch(() => undefined);
      }
    }
    return NextResponse.json({ ok: true, at: r.at, mode: r.outcome, leadId: r.leadId });
  } catch (e: any) {
    const status = typeof e?.status === 'number' && e.status >= 400 && e.status < 500 ? 400 : 502;
    return NextResponse.json({ error: 'No se pudo comprobar la reserva' }, { status });
  }
}
