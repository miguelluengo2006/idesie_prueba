import { NextRequest, NextResponse } from 'next/server';
import { siteUrlFrom } from '@/lib/crmServer';
import { bookCall, cancelCall, undoChanges } from '@/lib/gisellaActions';
import { agencyUser } from '@/lib/routeAuth';
import { isValidUUID } from '@/lib/validation';

export const maxDuration = 30;

// POST /api/gisella/do { kind: 'undo', list } | { kind: 'book', leadId, inicio } | { kind: 'cancel', leadId } → lo que el equipo confirma en el chat
export async function POST(req: NextRequest) {
  const auth = await agencyUser(req, { write: true });
  if ('error' in auth) return auth.error;
  const b = await req.json().catch(() => null);
  const site = siteUrlFrom(req);
  const lead = typeof b?.leadId === 'string' && isValidUUID(b.leadId) ? b.leadId : null;
  const r = b?.kind === 'undo' ? await undoChanges(auth.ownerId, b.list)
    : b?.kind === 'book' && lead && typeof b.inicio === 'string' ? await bookCall(auth.ownerId, lead, b.inicio, site)
    : b?.kind === 'cancel' && lead ? await cancelCall(auth.ownerId, lead, site)
    : { ok: false as const, error: 'Petición no válida' };
  return 'error' in r ? NextResponse.json({ error: r.error }, { status: 409 }) : NextResponse.json({ ok: true, message: r.message });
}
