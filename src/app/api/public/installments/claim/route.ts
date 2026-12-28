import { NextRequest, NextResponse } from 'next/server';
import { getClientIp } from '@/lib/security';
import { checkRateLimit } from '@/lib/validation';
import { isPlanToken } from '@/lib/installments';
import { claimInstallment } from '@/lib/installmentsServer';

// POST /api/public/installments/claim { token } → «Ya he pagado»: la cuota pasa a revisión del equipo
export async function POST(req: NextRequest) {
  if (!checkRateLimit(`cuota-claim:${getClientIp(req.headers)}`, 5, 60_000).allowed) return NextResponse.json({ error: 'Demasiados intentos. Espera un momento.' }, { status: 429 });
  const b = await req.json().catch(() => null);
  if (!isPlanToken(b?.token)) return NextResponse.json({ error: 'No encontramos este plan de pago.' }, { status: 404 });
  const r = await claimInstallment(b.token);
  if ('error' in r) return NextResponse.json({ error: r.error }, { status: r.status });
  return NextResponse.json({ ok: true });
}
