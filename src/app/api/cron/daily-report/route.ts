import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { sendTelegram, telegramConfigured } from '@/lib/telegram';
import { buildDailyReport, type MetaDay } from '@/lib/dailyReport';
import { runAutoDiscard } from '@/lib/autoDiscard';
import { loadGisella } from '@/lib/gisellaSettingsServer';
import { listOutbox } from '@/lib/outboxServer';
import { runCallReminders, runFollowups, runPendingFirstContacts } from '@/lib/setter/engine';

/**
 * GET /api/cron/daily-report — lo llama Vercel Cron cada mañana (ver vercel.json).
 * Descarta lo que lleva 7 días parado y manda por Telegram el informe del embudo.
 * Solo responde a Vercel: exige la cabecera «Authorization: Bearer CRON_SECRET».
 *
 * Opcional: META_ADS_TOKEN (token de lectura de la API de Marketing) añade el gasto y los leads de Meta de ayer.
 */
export const dynamic = 'force-dynamic';

async function metaYesterday(): Promise<MetaDay | null> {
  const token = process.env.META_ADS_TOKEN?.trim();
  if (!token) return null;
  const account = process.env.META_AD_ACCOUNT?.trim() || 'act_877483069095769';
  try {
    const url = `https://graph.facebook.com/v25.0/${account}/insights?date_preset=yesterday&level=account&breakdowns=country&fields=spend,actions&limit=100&access_token=${encodeURIComponent(token)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const data = await res.json();
    const rows = (data.data || []).map((r: any) => ({
      country: r.country || '—',
      spend: Number(r.spend || 0),
      leads: Number((r.actions || []).find((a: any) => a.action_type === 'offsite_conversion.fb_pixel_lead' || a.action_type === 'lead')?.value || 0),
    }));
    return { spend: rows.reduce((s: number, r: any) => s + r.spend, 0), leads: rows.reduce((s: number, r: any) => s + r.leads, 0), byCountry: rows };
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { data: owner } = await supabaseAdmin.from('profiles').select('id').order('created_at', { ascending: true }).limit(1).maybeSingle();
  if (!owner) return NextResponse.json({ error: 'No owner' }, { status: 503 });

  await loadGisella(owner.id);
  const discarded = await runAutoDiscard(supabaseAdmin, owner.id);
  // Lo que Gisella tenga activado en sus ajustes (también cada hora en /api/cron/tick)
  const firstContacts = await runPendingFirstContacts(supabaseAdmin, owner.id).catch(() => 0);
  const siteOrigin = process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin;
  const followups = await runFollowups(supabaseAdmin, owner.id, siteOrigin).catch(() => 0);
  const reminders = await runCallReminders(supabaseAdmin, owner.id, siteOrigin).catch(() => 0);

  const { data: leads, error } = await supabaseAdmin
    .from('leads')
    .select('id, name, phone, status, source, created_at, updated_at, last_contact_at, next_action_at, call_at, contact_attempts')
    .eq('owner_id', owner.id);
  if (error) return NextResponse.json({ error: 'Leads fetch failed' }, { status: 500 });

  // Nada sale solo: cada mañana se recuerda lo que hay preparado
  const waiting = await listOutbox(owner.id, siteOrigin).then((o) => o.items, () => []);
  const calls = waiting.filter((i) => i.kind === 'reminder').length;
  const report = buildDailyReport(leads || [], { meta: await metaYesterday() });
  const text = waiting.length ? `${report}\n\n✉️ <b>${waiting.length} ${waiting.length === 1 ? 'mensaje' : 'mensajes'} por enviar</b>${calls ? `, ${calls} de llamadas próximas` : ''}. Están en Tu día.` : report;
  const siteBase = process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin;
  const sent = telegramConfigured()
    ? await sendTelegram(discarded ? `${text}\n\n🗑 Descartados hoy por 7 días sin actualizar: ${discarded}` : text, { label: 'Abrir el CRM', url: `${siteBase}/portal/leads` })
    : false;

  return NextResponse.json({ sent, discarded, firstContacts, followups, reminders });
}
