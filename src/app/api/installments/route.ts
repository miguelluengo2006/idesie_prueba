import { NextRequest, NextResponse } from 'next/server';
import { agencyUser } from '@/lib/routeAuth';
import { siteUrlFrom } from '@/lib/crmServer';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { createPlan, listPlans } from '@/lib/installmentsServer';

// GET /api/installments → planes de cuotas y reservas pagadas que aún no tienen plan
export async function GET(req: NextRequest) {
  const auth = await agencyUser(req);
  if ('error' in auth) return auth.error;
  try {
    return NextResponse.json(await listPlans(auth.ownerId, siteUrlFrom(req)));
  } catch (e) {
    console.error('Cuotas:', e);
    return NextResponse.json({ error: 'No se pudieron cargar las cuotas.' }, { status: 500 });
  }
}

// POST /api/installments → crea el plan y se lo envía al alumno por correo
export async function POST(req: NextRequest) {
  const auth = await agencyUser(req, { write: true });
  if ('error' in auth) return auth.error;
  const b = await req.json().catch(() => null);
  if (!b || typeof b !== 'object') return NextResponse.json({ error: 'Petición no válida' }, { status: 400 });
  const { data: { user } } = await supabaseAdmin.auth.admin.getUserById(auth.userId);
  const str = (v: unknown) => (typeof v === 'string' ? v : '');
  const r = await createPlan(
    auth.ownerId,
    { orderId: str(b.orderId) || null, firstName: str(b.firstName), lastName: str(b.lastName), email: str(b.email), phone: str(b.phone), totalEur: Number(b.totalEur), count: Number(b.count), initialEur: Number(b.initialEur) || 0, firstDue: str(b.firstDue) },
    user?.email || 'equipo',
    siteUrlFrom(req)
  );
  if ('error' in r) return NextResponse.json({ error: r.error }, { status: r.status });
  return NextResponse.json(r);
}
