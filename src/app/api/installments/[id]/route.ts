import { NextRequest, NextResponse } from 'next/server';
import { agencyUser } from '@/lib/routeAuth';
import { siteUrlFrom } from '@/lib/crmServer';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { PLAN_ACTIONS, applyPlanAction, type PlanAction } from '@/lib/installmentsServer';

// PATCH /api/installments/:id { action, installmentId?, until? }
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await agencyUser(req, { write: true });
  if ('error' in auth) return auth.error;
  const { id } = await params;
  const b = await req.json().catch(() => null);
  if (!PLAN_ACTIONS.includes(b?.action)) return NextResponse.json({ error: 'Acción no válida' }, { status: 400 });
  const { data: { user } } = await supabaseAdmin.auth.admin.getUserById(auth.userId);
  const r = await applyPlanAction(auth.ownerId, id, b.action as PlanAction, { installmentId: b.installmentId, until: b.until }, user?.email || 'equipo', siteUrlFrom(req));
  if ('error' in r) return NextResponse.json({ error: r.error }, { status: r.status });
  return NextResponse.json({ ok: true, message: r.message });
}
