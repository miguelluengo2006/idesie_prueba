/** Solo servidor: usa la clave de servicio de Supabase y las cookies de la petición. */
import { createHash, randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { esc } from '@/lib/emailTemplates';
import { getClientIp, isBlocked } from '@/lib/security';
import { SITE_URL } from '@/lib/seo';
import {
  ENTER_PATH,
  LOGIN_TOKEN_TTL_MS,
  SESSION_COOKIE,
  SESSION_TTL_MS,
  isWellFormedToken,
  memberFromRow,
  type JobMember,
} from '@/lib/jobBoard';

/** Token nuevo en base64url (43 caracteres, 256 bits aleatorios) y su huella SHA-256, que es lo único que se guarda. */
export function newToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString('base64url');
  return { token, hash: hashToken(token) };
}

export const hashToken = (token: string) => createHash('sha256').update(token, 'utf8').digest('hex');

/** La persona con sesión abierta en la bolsa, o null. Para páginas y rutas del servidor. */
export async function currentMember(): Promise<{ member: JobMember; sessionId: string } | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!isWellFormedToken(token)) return null;
  const { data } = await supabaseAdmin
    .from('job_sessions')
    .select('id, expires_at, revoked_at, last_seen_at, job_board_members!inner(*)')
    .eq('token_hash', hashToken(token))
    .maybeSingle();
  if (!data || data.revoked_at || new Date(data.expires_at) <= new Date()) return null;
  const m = (data as any).job_board_members;
  if (!m?.active) return null;
  // Marca de actividad, como mucho una vez cada 10 minutos
  if (Date.now() - new Date(data.last_seen_at).getTime() > 10 * 60_000) {
    await supabaseAdmin.from('job_sessions').update({ last_seen_at: new Date().toISOString() }).eq('id', data.id);
  }
  return { member: memberFromRow(m), sessionId: data.id };
}

/**
 * Crea un enlace de acceso para ese email si tiene acceso activo. Devuelve null si no lo tiene: quien llama
 * responde lo mismo en los dos casos, para que nadie pueda averiguar qué emails están dados de alta.
 */
export async function createLoginLink(
  email: string,
  opts: { remember: boolean; ip: string; origin: string }
): Promise<{ link: string; member: JobMember } | null> {
  const { data: row } = await supabaseAdmin.from('job_board_members').select('*').eq('email', email).eq('active', true).maybeSingle();
  if (!row) return null;
  // Como mucho 5 enlaces por persona y hora (evita usar el formulario para llenar su buzón)
  const since = new Date(Date.now() - 3600_000).toISOString();
  const { count } = await supabaseAdmin
    .from('job_login_tokens')
    .select('id', { count: 'exact', head: true })
    .eq('member_id', row.id)
    .gte('created_at', since);
  if ((count ?? 0) >= 5) return null;

  const { token, hash } = newToken();
  const { error } = await supabaseAdmin.from('job_login_tokens').insert({
    member_id: row.id,
    token_hash: hash,
    remember: opts.remember,
    expires_at: new Date(Date.now() + LOGIN_TOKEN_TTL_MS).toISOString(),
    ip: opts.ip,
  });
  if (error) throw new Error(error.message);
  // El token va en el fragmento (#): el navegador no lo envía al servidor ni aparece en registros ni en analítica
  return { link: `${opts.origin}${ENTER_PATH}#t=${token}`, member: memberFromRow(row) };
}

/**
 * Canjea un enlace por una sesión. El enlace solo vale una vez: se marca como usado en la misma consulta que lo
 * comprueba, así dos peticiones a la vez no pueden abrir dos sesiones con él.
 */
export async function redeemLoginToken(
  token: string,
  meta: { ip: string; userAgent: string | null }
): Promise<{ sessionToken: string; maxAgeMs: number } | null> {
  if (!isWellFormedToken(token)) return null;
  const now = new Date().toISOString();
  const { data: used } = await supabaseAdmin
    .from('job_login_tokens')
    .update({ used_at: now })
    .eq('token_hash', hashToken(token))
    .is('used_at', null)
    .gt('expires_at', now)
    .select('member_id, remember')
    .maybeSingle();
  if (!used) return null;

  const { data: member } = await supabaseAdmin.from('job_board_members').select('id, active').eq('id', used.member_id).maybeSingle();
  if (!member?.active) return null;

  const maxAgeMs = used.remember ? SESSION_TTL_MS.remember : SESSION_TTL_MS.short;
  const { token: sessionToken, hash } = newToken();
  const { error } = await supabaseAdmin.from('job_sessions').insert({
    member_id: member.id,
    token_hash: hash,
    expires_at: new Date(Date.now() + maxAgeMs).toISOString(),
    ip: meta.ip,
    user_agent: meta.userAgent?.slice(0, 300) ?? null,
  });
  if (error) throw new Error(error.message);
  await supabaseAdmin.from('job_board_members').update({ last_login_at: now }).eq('id', member.id);
  return { sessionToken, maxAgeMs };
}

/** Cierra la sesión de esta cookie (si la hay). */
export async function revokeSession(token: string | undefined) {
  if (!isWellFormedToken(token)) return;
  await supabaseAdmin.from('job_sessions').update({ revoked_at: new Date().toISOString() }).eq('token_hash', hashToken(token)).is('revoked_at', null);
}

/** Cierra todas las sesiones de una persona (al quitarle el acceso desde el CRM). */
export async function revokeMemberSessions(memberId: string) {
  await supabaseAdmin.from('job_sessions').update({ revoked_at: new Date().toISOString() }).eq('member_id', memberId).is('revoked_at', null);
}

/** Opciones de la cookie de sesión: __Host- exige Secure, Path=/ y sin Domain. */
export const sessionCookieOptions = (maxAgeMs: number) => ({
  httpOnly: true,
  secure: true,
  sameSite: 'lax' as const,
  path: '/',
  maxAge: Math.floor(maxAgeMs / 1000),
});

/** Email con el enlace de acceso. */
export function loginEmail(name: string, link: string): { subject: string; html: string; text: string } {
  const hi = name ? `Hola, ${name.split(' ')[0]}:` : 'Hola:';
  const subject = 'Tu enlace para entrar en la bolsa de empleo de IDESIE';
  const text = `${hi}\n\nPulsa este enlace para entrar en la bolsa de empleo de IDESIE. Caduca en 15 minutos y solo sirve una vez:\n${link}\n\nSi no lo has pedido tú, ignora este correo: nadie puede entrar sin él.\n\nIDESIE Business & Tech School`;
  const html = `<!doctype html><html lang="es"><body style="margin:0;background:#eef3fc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#0d1522">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="520" cellpadding="0" cellspacing="0" style="max-width:520px;width:100%;background:#ffffff;border-radius:16px;overflow:hidden">
<tr><td style="background:#0a1f44;padding:24px 28px;color:#ffffff;font:700 13px/1 sans-serif;letter-spacing:.24em;text-transform:uppercase">IDESIE · Bolsa de empleo</td></tr>
<tr><td style="padding:28px">
<p style="margin:0 0 14px;font-size:16px">${esc(hi)}</p>
<p style="margin:0 0 22px;font-size:16px;line-height:1.55">Pulsa el botón para entrar en la bolsa de empleo. El enlace caduca en <b>15 minutos</b> y solo sirve una vez.</p>
<a href="${esc(link)}" style="display:inline-block;background:#0063e6;color:#ffffff;border-radius:999px;padding:14px 26px;font:700 15px/1 sans-serif;text-decoration:none">Entrar en la bolsa de empleo</a>
<p style="margin:26px 0 0;font-size:13px;line-height:1.55;color:#5b6577">Si no lo has pedido tú, ignora este correo: nadie puede entrar sin él.</p>
</td></tr></table></td></tr></table></body></html>`;
  return { subject, html, text };
}

/**
 * Filtro común de los POST de la bolsa: la petición tiene que venir de esta misma web (cabecera Origin; bloquea
 * formularios trampa en otros sitios) y la IP no puede estar bloqueada. Devuelve la respuesta de error o null.
 */
export async function guardJobBoardPost(req: Request): Promise<Response | null> {
  const origin = req.headers.get('origin');
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
  let sameOrigin = false;
  try {
    sameOrigin = !!origin && !!host && new URL(origin).host === host;
  } catch {
    sameOrigin = false;
  }
  if (!sameOrigin) return Response.json({ error: 'Petición no permitida' }, { status: 403 });
  const ip = getClientIp(req.headers);
  if (await isBlocked(ip)) return Response.json({ error: 'Acceso bloqueado temporalmente' }, { status: 403 });
  return null;
}

/** Dirección base para el enlace del email: en producción siempre la canónica; en local, la de la petición. */
export function linkOrigin(req: Request): string {
  if (process.env.NODE_ENV === 'production') return SITE_URL;
  return new URL(req.url).origin;
}

/* ── Canal de empresas ───────────────────────────────────────────────────── */

export const COMPANY_FORM_PATH = '/empresas/publicar-oferta';
export const COMPANY_TRACK_PATH = '/empresas/seguimiento-oferta';

/** Envía un email con Resend. Devuelve false si no está configurado o falla (nunca lanza). */
export async function sendJobMail(to: string, mail: { subject: string; html: string; text: string }, replyTo?: string): Promise<boolean> {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key || !to) return false;
  try {
    const { sendLeadMail } = await import('@/lib/leadMailer');
    await sendLeadMail({ resendApiKey: key, from: process.env.RESEND_FROM?.trim() || 'IDESIE <onboarding@resend.dev>', to }, { ...mail, replyTo });
    return true;
  } catch (e) {
    console.error('[bolsa] email no enviado', e instanceof Error ? e.message : e);
    return false;
  }
}

/** A quién avisar en IDESIE de una oferta nueva de empresa. */
export const idesieNotifyEmail = () => process.env.LEAD_NOTIFY_EMAIL?.trim() || process.env.ADMIN_EMAIL?.trim() || 'info@idesie.com';

/** Guarda la oferta de la empresa con su enlace de seguimiento (solo la huella). Devuelve el id y el token en claro. */
export async function createCompanyOffer(row: Record<string, unknown>, ip: string): Promise<{ id: string; token: string }> {
  const { token, hash } = newToken();
  const { data, error } = await supabaseAdmin.from('job_offers').insert({ ...row, tracking_hash: hash, submit_ip: ip }).select('id').single();
  if (error) throw new Error(error.message);
  return { id: data.id, token };
}

/** La oferta de ese enlace de seguimiento, o null. */
export async function offerByTrackingToken(token: string) {
  if (!isWellFormedToken(token)) return null;
  const { data } = await supabaseAdmin.from('job_offers').select('*').eq('tracking_hash', hashToken(token)).eq('source', 'empresa').maybeSingle();
  return data;
}

function shell(title: string, body: string) {
  return `<!doctype html><html lang="es"><body style="margin:0;background:#eef3fc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#0d1522">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#ffffff;border-radius:16px;overflow:hidden">
<tr><td style="background:#0a1f44;padding:22px 28px;color:#ffffff;font:700 12px/1 sans-serif;letter-spacing:.24em;text-transform:uppercase">${esc(title)}</td></tr>
<tr><td style="padding:28px;font-size:15px;line-height:1.6">${body}</td></tr></table></td></tr></table></body></html>`;
}
const btn = (href: string, label: string) =>
  `<a href="${esc(href)}" style="display:inline-block;background:#0063e6;color:#ffffff;border-radius:999px;padding:13px 24px;font:700 15px/1 sans-serif;text-decoration:none">${esc(label)}</a>`;

/** A la empresa, al recibir su oferta. */
export function companyReceivedEmail(o: { title: string; contactName: string }, trackLink: string) {
  const hi = `Hola, ${o.contactName.split(' ')[0]}:`;
  return {
    subject: `Hemos recibido tu oferta: ${o.title}`,
    text: `${hi}\n\nHemos recibido tu oferta «${o.title}». Nuestro equipo la revisa y, cuando esté publicada en la bolsa de empleo de IDESIE, te avisaremos. Las candidaturas de alumnos y alumni te llegarán a este email.\n\nSigue el estado de tu oferta y ciérrala cuando cubras el puesto:\n${trackLink}\n\nGuarda este enlace: es privado y no hace falta cuenta.\n\nIDESIE · Recluta Talento`,
    html: shell(
      'Recluta Talento IDESIE',
      `<p style="margin:0 0 14px">${esc(hi)}</p><p style="margin:0 0 14px">Hemos recibido tu oferta <b>${esc(o.title)}</b>. Nuestro equipo la revisa y, cuando esté publicada en la bolsa de empleo de IDESIE, te avisaremos. Las candidaturas de alumnos y alumni te llegarán a este email.</p><p style="margin:0 0 22px">Desde este enlace puedes seguir el estado de tu oferta y cerrarla cuando cubras el puesto:</p>${btn(trackLink, 'Seguir mi oferta')}<p style="margin:22px 0 0;font-size:13px;color:#5b6577">Guarda este correo: el enlace es privado y no necesitas cuenta.</p>`
    ),
  };
}

/** A la empresa, cuando IDESIE publica su oferta (el enlace de seguimiento es el del primer correo: no se guarda en claro). */
export function companyPublishedEmail(o: { title: string; contactName: string }) {
  return {
    subject: `Tu oferta ya está publicada: ${o.title}`,
    text: `Hola, ${o.contactName.split(' ')[0]}:\n\nTu oferta «${o.title}» ya está publicada en la bolsa de empleo de IDESIE. Te enviaremos cada candidatura a este email.\n\nPuedes seguirla y cerrarla con el enlace del correo de confirmación que te enviamos al recibirla.\n\nIDESIE · Recluta Talento`,
    html: shell(
      'Recluta Talento IDESIE',
      `<p style="margin:0 0 14px">Hola, ${esc(o.contactName.split(' ')[0])}:</p><p style="margin:0 0 14px">Tu oferta <b>${esc(o.title)}</b> ya está publicada en la bolsa de empleo de IDESIE. Te enviaremos cada candidatura a este email.</p><p style="margin:0;font-size:13px;color:#5b6577">Puedes seguirla y cerrarla con el enlace del correo de confirmación que te enviamos al recibirla.</p>`
    ),
  };
}

/** A la empresa, con cada candidatura (responder al email escribe directamente al candidato). */
export function candidateEmail(o: { title: string }, c: { name: string; email: string; kind: string; program: string; message: string }) {
  const who = c.name || c.email;
  const profile = `${c.kind === 'alumno' ? 'Alumno de IDESIE' : 'Alumni de IDESIE'}${c.program ? ` · ${c.program}` : ''}`;
  return {
    subject: `Nueva candidatura para ${o.title}: ${who}`,
    text: `Nueva candidatura para «${o.title}»\n\n${who} <${c.email}>\n${profile}\n\n${c.message || '(sin mensaje)'}\n\nResponde a este email para escribirle directamente.\n\nIDESIE · Recluta Talento`,
    html: shell(
      'Nueva candidatura',
      `<p style="margin:0 0 6px;font-size:13px;color:#5b6577">${esc(o.title)}</p><p style="margin:0;font-size:18px;font-weight:700;color:#0a1f44">${esc(who)}</p><p style="margin:4px 0 0"><a href="mailto:${esc(c.email)}" style="color:#0052cc">${esc(c.email)}</a> · ${esc(profile)}</p>${c.message ? `<div style="margin:18px 0 0;padding:14px 16px;background:#eef3fc;border-radius:12px;white-space:pre-line">${esc(c.message)}</div>` : ''}<p style="margin:20px 0 0;font-size:13px;color:#5b6577">Responde a este email para escribirle directamente.</p>`
    ),
  };
}

/** A IDESIE, cuando llega una oferta de empresa para revisar. */
export function newCompanyOfferEmail(o: { title: string; company: string; contactName: string; contactEmail: string }, panelLink: string) {
  return {
    subject: `Oferta nueva para revisar: ${o.title} · ${o.company}`,
    text: `${o.company} ha enviado la oferta «${o.title}» (contacto: ${o.contactName}, ${o.contactEmail}). Revísala y publícala desde el CRM: ${panelLink}`,
    html: shell('Bolsa de empleo · oferta nueva', `<p style="margin:0 0 6px"><b>${esc(o.company)}</b> ha enviado la oferta <b>${esc(o.title)}</b>.</p><p style="margin:0 0 22px">Contacto: ${esc(o.contactName)} · ${esc(o.contactEmail)}</p>${btn(panelLink, 'Revisar en el CRM')}`),
  };
}
