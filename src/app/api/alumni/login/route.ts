import { NextRequest, NextResponse, after } from 'next/server';
import { getClientIp, reportSuspicious } from '@/lib/security';
import { checkRateLimit, isValidEmail } from '@/lib/validation';
import { normalizeEmail } from '@/lib/jobBoard';
import { createLoginLink, guardJobBoardPost, linkOrigin, loginEmail } from '@/lib/jobBoardServer';
import { sendLeadMail } from '@/lib/leadMailer';

// Siempre la misma respuesta, esté o no dado de alta el email: así no se puede averiguar quién tiene acceso.
const SAME_ANSWER = { ok: true, message: 'Si tu email tiene acceso, te acabamos de enviar un enlace para entrar. Revisa tu bandeja (y el correo no deseado).' };

// POST /api/alumni/login { email, remember, website } → envía el enlace de acceso a la bolsa de empleo
export async function POST(req: NextRequest) {
  const blocked = await guardJobBoardPost(req);
  if (blocked) return blocked;
  const ip = getClientIp(req.headers);
  const ua = req.headers.get('user-agent');

  if (!checkRateLimit(`bolsa-login:${ip}`, 5, 10 * 60_000).allowed) {
    await reportSuspicious({ ip, kind: 'rate_limited', path: '/api/alumni/login', userAgent: ua });
    return NextResponse.json({ error: 'Demasiados intentos. Espera unos minutos.' }, { status: 429 });
  }

  const body = await req.json().catch(() => null);
  // Campo trampa invisible: solo lo rellenan los bots
  if (body?.website) {
    await reportSuspicious({ ip, kind: 'bot_honeypot', path: '/api/alumni/login', userAgent: ua });
    return NextResponse.json(SAME_ANSWER);
  }
  const email = normalizeEmail(body?.email);
  if (!isValidEmail(email)) return NextResponse.json({ error: 'Escribe un email válido.' }, { status: 400 });
  if (!checkRateLimit(`bolsa-login-email:${email}`, 3, 10 * 60_000).allowed) return NextResponse.json(SAME_ANSWER);

  // Todo el trabajo (buscar el email, crear el enlace y enviarlo) va DESPUÉS de responder, y la respuesta sale
  // siempre con el mismo retraso: ni el contenido ni el tiempo dejan saber si el email tiene acceso.
  const remember = body?.remember === true;
  const origin = linkOrigin(req);
  after(async () => {
    try {
      const result = await createLoginLink(email, { remember, ip, origin });
      if (!result) return;
      const key = process.env.RESEND_API_KEY?.trim();
      if (!key) return console.error('[bolsa] RESEND_API_KEY no configurada: no se puede enviar el enlace de acceso');
      const mail = loginEmail(result.member.name, result.link);
      await sendLeadMail(
        { resendApiKey: key, from: process.env.RESEND_FROM?.trim() || 'IDESIE <onboarding@resend.dev>', to: email },
        { subject: mail.subject, html: mail.html, text: mail.text }
      );
    } catch (e) {
      console.error('[bolsa] error enviando el enlace de acceso', e instanceof Error ? e.message : e);
    }
  });
  await new Promise((r) => setTimeout(r, 400 + Math.random() * 200));
  return NextResponse.json(SAME_ANSWER);
}
