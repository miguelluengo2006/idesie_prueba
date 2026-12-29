import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { requireAgencyPrincipal } from '@/lib/agencyAccess';
import { getEffectiveOwnerId, canWrite } from '@/lib/teamUtils';
import { isValidUUID, sanitizeString } from '@/lib/validation';
import { loadGisella } from '@/lib/gisellaSettingsServer';
import { followupTemplateName, sendHumanMessage, sendTeamTemplate, setterEnabled } from '@/lib/setter/engine';
import { withinServiceWindow } from '@/lib/whatsappCloud';

async function guard(req: NextRequest, id: string, write: boolean) {
  if (!isValidUUID(id)) return { error: NextResponse.json({ error: 'Invalid lead ID' }, { status: 400 }) };
  const auth = req.headers.get('Authorization');
  if (!auth?.startsWith('Bearer ')) return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  const { data: { user } } = await supabaseAdmin.auth.getUser(auth.slice(7));
  if (!user) return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  const forbidden = await requireAgencyPrincipal(supabaseAdmin, user.id, req);
  if (forbidden) return { error: forbidden };
  const { ownerId, role } = await getEffectiveOwnerId(supabaseAdmin, user.id);
  if (write && !canWrite(role)) return { error: NextResponse.json({ error: 'Sin permiso' }, { status: 403 }) };
  const { data: lead } = await supabaseAdmin.from('leads').select('id, owner_id, setter_mode, wa_last_inbound_at').eq('id', id).maybeSingle();
  if (!lead || lead.owner_id !== ownerId) return { error: NextResponse.json({ error: 'Lead not found' }, { status: 404 }) };
  return { lead };
}

// GET /api/leads/[id]/whatsapp — la conversación de WhatsApp del lead y quién la lleva
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await guard(req, id, false);
  if ('error' in g) return g.error;
  const cfg = await loadGisella(g.lead.owner_id);
  const { data } = await supabaseAdmin.from('wa_messages').select('id, direction, author, body, status, created_at').eq('lead_id', id).order('created_at', { ascending: true }).limit(200);
  return NextResponse.json({
    messages: data || [],
    mode: g.lead.setter_mode,
    windowOpen: withinServiceWindow(g.lead.wa_last_inbound_at),
    setterOn: setterEnabled(),
    chat: cfg.chat,
    canTemplate: cfg.paid && !!followupTemplateName(),
  });
}

// POST /api/leads/[id]/whatsapp { body } | { template: 'followup' } — alguien del equipo escribe desde el CRM (y la IA deja de contestar)
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await guard(req, id, true);
  if ('error' in g) return g.error;
  const payload = await req.json().catch(() => ({}));
  if (payload?.template === 'followup') {
    await loadGisella(g.lead.owner_id);
    const t = await sendTeamTemplate(supabaseAdmin, id);
    return t.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: t.error }, { status: 409 });
  }
  const body = sanitizeString(String(payload?.body || ''), 4000).trim();
  if (!body) return NextResponse.json({ error: 'Escribe el mensaje' }, { status: 400 });
  const r = await sendHumanMessage(supabaseAdmin, id, body);
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 409 });
  return NextResponse.json({ ok: true });
}
