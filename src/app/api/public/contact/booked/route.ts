import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { checkRateLimit } from '@/lib/validation';
import { getClientIp } from '@/lib/security';
import { sendCapiEvent, validLeadToken } from '@/lib/metaCapi';
import { sendTelegram } from '@/lib/telegram';

const plain = (v: unknown) => String(v ?? '').replace(/[<>&]/g, '');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// POST /api/public/contact/booked — quien acaba de inscribirse ha reservado la llamada en el Calendly incrustado.
// Calendly avisa al navegador; el navegador nos lo cuenta con el id del lead y la firma que le dimos al crearlo,
// así nadie puede marcar como «llamada» un lead ajeno. Pasa el lead a «Llamada» (si seguía en «Nuevo») y lo anota.
export async function POST(req: NextRequest) {
  const ip = getClientIp(req.headers);
  if (!checkRateLimit(`booked:${ip}`, 5, 60 * 1000).allowed) {
    return NextResponse.json({ error: 'Demasiados intentos' }, { status: 429 });
  }

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }

  const id = typeof body.id === 'string' && UUID_RE.test(body.id) ? body.id : null;
  if (!id || !validLeadToken(id, body.token)) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 403 });
  }

  const { data: lead } = await supabaseAdmin.from('leads').select('id, name, email, phone, status, notes, source, kind').eq('id', id).maybeSingle();
  if (!lead) return NextResponse.json({ error: 'No encontrado' }, { status: 404 });

  const stamp = new Date().toLocaleString('es-ES', { timeZone: 'Europe/Madrid', dateStyle: 'short', timeStyle: 'short' });
  const note = `[${stamp}] Ha reservado la llamada en Calendly desde la web (mira el día y la hora en Calendly).`;
  const update: Record<string, unknown> = { notes: lead.notes ? `${lead.notes}\n${note}` : note, updated_at: new Date().toISOString() };
  if (lead.status === 'new') update.status = 'call';

  const { error } = await supabaseAdmin.from('leads').update(update).eq('id', id);
  if (error) {
    console.error('booked: could not update lead', error);
    return NextResponse.json({ error: 'No se pudo guardar' }, { status: 500 });
  }

  if (body.consent?.marketing === true) {
    const origin = process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin;
    await sendCapiEvent({
      eventName: 'Schedule',
      eventId: `call-${id}`,
      sourceUrl: `${origin}/landing`,
      email: lead.email,
      phone: lead.phone,
      name: lead.name,
      ip,
      userAgent: req.headers.get('user-agent'),
      fbp: typeof body.fbp === 'string' ? body.fbp : null,
      fbc: typeof body.fbc === 'string' ? body.fbc : null,
    });
  }

  const siteBase = process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin;
  await sendTelegram(
    ['📅 <b>Llamada reservada en Calendly</b>', `👤 ${plain(lead.name)}`, lead.phone ? `📱 ${plain(lead.phone)}` : '', lead.email ? `✉️ ${plain(lead.email)}` : '']
      .filter(Boolean)
      .join('\n'),
    { label: 'Abrir en el panel', url: `${siteBase}/portal/leads?open=${id}` }
  );

  return NextResponse.json({ success: true });
}
