import { NextRequest, NextResponse } from 'next/server';
import { agencyUser } from '@/lib/routeAuth';
import { cleanSettings } from '@/lib/gisellaSettings';
import { savedGisella } from '@/lib/gisellaSettingsServer';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { forgetTemplates, loadTemplates } from '@/lib/waTemplatesServer';
import { whatsappConfigured } from '@/lib/whatsappCloud';

async function state(ownerId: string) {
  const settings = await savedGisella(ownerId);
  const { data } = await supabaseAdmin
    .from('wa_messages').select('created_at').eq('owner_id', ownerId).eq('direction', 'out').in('status', ['sent', 'delivered', 'read']).ilike('body', '%plantilla «%').order('created_at', { ascending: false }).limit(1).maybeSingle();
  const env = (n: string) => process.env[n]?.trim() || null;
  const meta = await loadTemplates();
  return {
    settings,
    meta: { names: meta.error ? [] : [...new Set(meta.templates.map((t) => t.name))], error: meta.error },
    /** Último mensaje de pago: 30 días después se puede sacar el número de Meta */
    lastPaidAt: (data?.created_at as string | undefined) ?? null,
    checks: { whatsapp: whatsappConfigured(), ai: !!env('ANTHROPIC_API_KEY'), blocked: process.env.SETTER_ENABLED === 'false' },
    templates: { first: env('WHATSAPP_TEMPLATE_FIRST'), followup: env('WHATSAPP_TEMPLATE_FOLLOWUP'), reminder: env('WHATSAPP_TEMPLATE_REMINDER'), reminderMeet: env('WHATSAPP_TEMPLATE_REMINDER_MEET') },
  };
}

// GET /api/gisella/settings → ajustes en uso y qué está conectado
export async function GET(req: NextRequest) {
  const auth = await agencyUser(req);
  if ('error' in auth) return auth.error;
  forgetTemplates();
  return NextResponse.json(await state(auth.ownerId));
}

// PUT /api/gisella/settings { …ajustes } → guarda; valen desde el siguiente mensaje
export async function PUT(req: NextRequest) {
  const auth = await agencyUser(req, { write: true });
  if ('error' in auth) return auth.error;
  const b = await req.json().catch(() => null);
  if (!b || typeof b !== 'object') return NextResponse.json({ error: 'Petición no válida' }, { status: 400 });
  const settings = cleanSettings(b, await savedGisella(auth.ownerId));
  const { error } = await supabaseAdmin.from('gisella_settings').upsert({ owner_id: auth.ownerId, settings, updated_by: auth.userId, updated_at: new Date().toISOString() });
  if (error) return NextResponse.json({ error: 'No se han podido guardar los ajustes.' }, { status: 500 });
  return NextResponse.json(await state(auth.ownerId));
}
