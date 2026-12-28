import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { requireAgencyPrincipal } from '@/lib/agencyAccess';
import { getEffectiveOwnerId, canWrite } from '@/lib/teamUtils';
import { isValidEmail, isValidUUID, sanitizeString } from '@/lib/validation';
import { isLeadStatus } from '@/lib/admissions';
import { upsertContacts } from '@/lib/crmServer';
import { runAutoDiscard } from '@/lib/autoDiscard';

async function authenticate(req: NextRequest) {
  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) return null;
  const token = authHeader.replace('Bearer ', '');
  const { data: { user }, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !user) return null;
  return user;
}

// GET /api/leads - list the agency's proposal requests
export async function GET(req: NextRequest) {
  const user = await authenticate(req);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const forbidden = await requireAgencyPrincipal(supabaseAdmin, user.id, req);
  if (forbidden) return forbidden;

  const { ownerId } = await getEffectiveOwnerId(supabaseAdmin, user.id);

  // Lo que lleva una semana sin moverse se descarta solo antes de enseñar la lista
  const autoDiscarded = await runAutoDiscard(supabaseAdmin, ownerId);

  const { data, error } = await supabaseAdmin
    .from('leads')
    .select('*')
    .eq('owner_id', ownerId)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Leads fetch error:', error);
    return NextResponse.json({ error: 'Failed to fetch leads' }, { status: 500 });
  }

  // Último mensaje de WhatsApp de cada lead (para ver de un vistazo qué lleva Gisella y quién espera respuesta)
  const leads: any[] = data || [];
  const { data: msgs } = await supabaseAdmin
    .from('wa_messages')
    .select('lead_id, direction, author, body, status, created_at')
    .eq('owner_id', ownerId)
    .order('created_at', { ascending: false })
    .limit(5000);
  const last = new Map<string, any>();
  const count = new Map<string, number>();
  for (const m of msgs || []) {
    if (!m.lead_id) continue;
    if (!last.has(m.lead_id)) last.set(m.lead_id, { direction: m.direction, author: m.author, body: String(m.body || '').slice(0, 240), status: m.status, created_at: m.created_at });
    count.set(m.lead_id, (count.get(m.lead_id) || 0) + 1);
  }
  for (const l of leads) {
    l.wa_last = last.get(l.id) || null;
    l.wa_count = count.get(l.id) || 0;
  }

  return NextResponse.json({ leads, autoDiscarded });
}

// POST /api/leads - alta manual de un lead (te escribió por teléfono, en una feria, por WhatsApp…)
export async function POST(req: NextRequest) {
  const user = await authenticate(req);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const forbidden = await requireAgencyPrincipal(supabaseAdmin, user.id, req);
  if (forbidden) return forbidden;

  const { ownerId, role } = await getEffectiveOwnerId(supabaseAdmin, user.id);
  if (!canWrite(role)) return NextResponse.json({ error: 'No tienes permiso para añadir leads' }, { status: 403 });

  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: 'Datos no válidos' }, { status: 400 });

  const name = sanitizeString(String(body.name || ''), 200);
  const email = String(body.email || '').trim().toLowerCase();
  const phone = sanitizeString(String(body.phone || ''), 25);
  const company = sanitizeString(String(body.company || ''), 200);
  const message = sanitizeString(String(body.message || ''), 4000) || 'Añadido a mano.';

  if (!name) return NextResponse.json({ error: 'Falta el nombre' }, { status: 400 });
  if (email && !isValidEmail(email)) return NextResponse.json({ error: 'El email no es válido' }, { status: 400 });
  if (!email && !phone) return NextResponse.json({ error: 'Pon al menos un email o un teléfono' }, { status: 400 });

  // Etapa y convocatoria opcionales: así se añade a alguien directamente a mitad del proceso (p. ej. desde la línea de tiempo)
  const status = body.status === undefined ? 'new' : body.status;
  if (!isLeadStatus(status)) return NextResponse.json({ error: 'Etapa no válida' }, { status: 400 });
  let cohortId: string | null = null;
  if (body.cohort_id) {
    if (typeof body.cohort_id !== 'string' || !isValidUUID(body.cohort_id)) return NextResponse.json({ error: 'Convocatoria no válida' }, { status: 400 });
    const { data: cohort } = await supabaseAdmin.from('cohorts').select('id').eq('id', body.cohort_id).eq('owner_id', ownerId).maybeSingle();
    if (!cohort) return NextResponse.json({ error: 'Convocatoria no encontrada' }, { status: 404 });
    cohortId = cohort.id;
  }

  const { data, error } = await supabaseAdmin
    .from('leads')
    .insert({ owner_id: ownerId, name, email, phone: phone || null, company: company || null, message, source: 'manual', kind: 'proposal', status, cohort_id: cohortId })
    .select('*')
    .single();
  if (error) {
    console.error('Lead create error:', error);
    return NextResponse.json({ error: 'No se pudo crear el lead' }, { status: 500 });
  }

  // También entra en Contactos (sin consentimiento: haber hablado con él no es haber aceptado campañas)
  if (email) {
    await upsertContacts(supabaseAdmin, ownerId, [{ email, name, phone, company }], { source: 'lead', consent: false, extraTags: ['Lead'] }).catch((e) =>
      console.error('Lead create: contact not created:', e)
    );
  }
  return NextResponse.json({ lead: data });
}
