import { NextRequest, NextResponse } from 'next/server';
import { flywireSecret, parseFlywireEvent, verifyFlywireDigest } from '@/lib/flywire';
import { processFlywireEvent } from '@/lib/shopServer';
import { processStudentFlywireEvent } from '@/lib/studentsServer';
import { isPaymentReference } from '@/lib/students';
import { processInstallmentFlywireEvent } from '@/lib/installmentsServer';
import { isInstallmentReference } from '@/lib/installments';

// POST /api/webhooks/flywire — avisos de pago de Flywire (firma X-Flywire-Digest sobre el cuerpo sin tocar).
// Flywire reintenta si no recibe 2xx, así que los duplicados y los pedidos desconocidos también responden 200.
export async function POST(req: NextRequest) {
  const secret = flywireSecret();
  if (!secret) return NextResponse.json({ error: 'Webhook no configurado' }, { status: 503 });

  const raw = await req.text();
  if (!verifyFlywireDigest(raw, req.headers.get('x-flywire-digest'), secret)) {
    return NextResponse.json({ error: 'Firma no válida' }, { status: 401 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: 'Cuerpo no válido' }, { status: 400 });
  }
  const event = parseFlywireEvent(payload);
  if (!event) return NextResponse.json({ ok: true, outcome: 'ignored' });

  try {
    const origin = process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin;
    // Cuotas del pago a plazos (referencia CUO-…)
    if (isInstallmentReference(event.reference)) {
      return NextResponse.json({ ok: true, outcome: await processInstallmentFlywireEvent(event, payload, origin) });
    }
    // Pagos de matrícula del espacio de alumnos (referencia MAT-…); el resto son pedidos de la tienda
    if (isPaymentReference(event.reference)) {
      return NextResponse.json({ ok: true, outcome: await processStudentFlywireEvent(event, origin) });
    }
    const outcome = await processFlywireEvent(event, payload);
    return NextResponse.json({ ok: true, outcome });
  } catch (e) {
    console.error('Flywire webhook:', e);
    return NextResponse.json({ error: 'Error al procesar' }, { status: 500 });
  }
}
