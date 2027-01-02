import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { runCallReminders, runFollowups, runPendingFirstContacts, runUnanswered, setterEnabled } from '@/lib/setter/engine';
import { weeklyLearning } from '@/lib/setter/lessons';
import { sendTelegram } from '@/lib/telegram';
import { runInstallmentNotices } from '@/lib/installmentsServer';
import { loadGisella } from '@/lib/gisellaSettingsServer';
import { runDocReminders } from '@/lib/docReminders';
import { after } from 'next/server';
import { calendlyConfigured, syncCalendly } from '@/lib/calendlyServer';

/**
 * Tarea de cada hora: recordatorios de llamada (unas horas antes) seguimientos de Gisella y avisos de cuotas.
 * La lanza la propia base de datos (pg_cron + pg_net) con un token aleatorio guardado en su Vault;
 * aquí solo se guarda su huella (tabla cron_tokens), así que el token no está en ningún otro sitio.
 * También vale la cabecera de Vercel «Authorization: Bearer CRON_SECRET».
 */
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

async function authorized(req: NextRequest): Promise<boolean> {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get('authorization') === `Bearer ${secret}`) return true;
  const token = req.headers.get('x-cron-token') || '';
  if (token.length < 32 || token.length > 200) return false;
  const { data } = await supabaseAdmin.from('cron_tokens').select('token_hash').eq('name', 'tick').maybeSingle();
  if (!data?.token_hash) return false;
  const got = crypto.createHash('sha256').update(token).digest('hex');
  return got.length === data.token_hash.length && crypto.timingSafeEqual(Buffer.from(got), Buffer.from(data.token_hash));
}

async function run(req: NextRequest) {
  if (!(await authorized(req))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { data: owner } = await supabaseAdmin.from('profiles').select('id').order('created_at', { ascending: true }).limit(1).maybeSingle();
  if (!owner) return NextResponse.json({ error: 'No owner' }, { status: 503 });
  const siteOrigin = process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin;
  const cfg = await loadGisella(owner.id);
  // Cada 5 minutos solo se repasa lo que ha quedado sin contestar; el resto, una vez a la hora
  // Las reservas de Calendly también cada 5 minutos (con el plan gratuito Calendly no avisa por su cuenta)
  const calendly = calendlyConfigured() ? await syncCalendly(owner.id, siteOrigin).catch((e) => (console.error('tick: calendly', e), null)) : null;
  if (new URL(req.url).searchParams.get('only') === 'replies') {
    return NextResponse.json({ replies: await runUnanswered(supabaseAdmin, owner.id, siteOrigin).catch((e) => (console.error('tick: replies', e), 0)), calendly });
  }
  const reminders = await runCallReminders(supabaseAdmin, owner.id, siteOrigin).catch((e) => (console.error('tick: reminders', e), 0));
  // Un solo aviso a quien dejó sus datos y no ha reservado
  const notices = await runPendingFirstContacts(supabaseAdmin, owner.id).catch((e) => (console.error('tick: notices', e), 0));
  const followups = await runFollowups(supabaseAdmin, owner.id, siteOrigin).catch((e) => (console.error('tick: followups', e), 0));
  const installments = await runInstallmentNotices(siteOrigin).catch((e) => (console.error('tick: installments', e), { sent: 0, closed: 0 }));
  const docs = await runDocReminders(owner.id, siteOrigin).catch((e) => (console.error('tick: docs', e), 0));
  // Una vez por semana Gisella repasa sus conversaciones y propone qué mejorar; el equipo lo aprueba en el CRM
  if (cfg.chat && setterEnabled()) {
    after(async () => {
      const r = await weeklyLearning(supabaseAdmin, owner.id).catch((e) => (console.error('tick: learning', e), null));
      if (r?.ok && r.proposed) {
        await sendTelegram(`🎓 <b>Gisella ha aprendido algo</b>\nHa repasado ${r.reviewed} conversaciones y propone ${r.proposed} ${r.proposed === 1 ? 'mejora' : 'mejoras'}. No las usa hasta que las apruebes.`, { label: 'Revisar', url: `${siteOrigin.replace(/\/$/, '')}/portal/gisella` }).catch(() => false);
      }
    });
  }
  return NextResponse.json({ reminders, notices, followups, installments, docs, calendly });
}

export const POST = run;
export const GET = run;
