import { NextRequest, NextResponse } from 'next/server';
import { getClientIp, reportSuspicious } from '@/lib/security';
import { checkRateLimit } from '@/lib/validation';
import { companyOfferFromBody } from '@/lib/jobBoard';
import { sendTelegram } from '@/lib/telegram';
import {
  COMPANY_TRACK_PATH,
  companyReceivedEmail,
  createCompanyOffer,
  guardJobBoardPost,
  idesieNotifyEmail,
  linkOrigin,
  newCompanyOfferEmail,
  sendJobMail,
} from '@/lib/jobBoardServer';

const plain = (v: unknown) => String(v ?? '').replace(/[<>&]/g, '');

// POST /api/public/job-offers → una empresa envía su oferta (sin cuenta). Entra «En revisión» en el CRM.
export async function POST(req: NextRequest) {
  const blocked = await guardJobBoardPost(req);
  if (blocked) return blocked;
  const ip = getClientIp(req.headers);
  const ua = req.headers.get('user-agent');
  if (!checkRateLimit(`ofertas-empresa:${ip}`, 3, 60 * 60_000).allowed) {
    await reportSuspicious({ ip, kind: 'rate_limited', path: '/api/public/job-offers', userAgent: ua });
    return NextResponse.json({ error: 'Has enviado varias ofertas seguidas. Espera un rato o escríbenos a info@idesie.com.' }, { status: 429 });
  }
  const body = await req.json().catch(() => null);
  if (body?.website) {
    await reportSuspicious({ ip, kind: 'bot_honeypot', path: '/api/public/job-offers', userAgent: ua });
    return NextResponse.json({ ok: true });
  }
  const v = companyOfferFromBody(body);
  if ('error' in v) return NextResponse.json({ error: v.error }, { status: 400 });

  try {
    const { id, token } = await createCompanyOffer(v.row, ip);
    const origin = linkOrigin(req);
    const r = v.row as Record<string, string>;
    await Promise.all([
      sendJobMail(v.contactEmail, companyReceivedEmail({ title: r.title, contactName: r.contact_name }, `${origin}${COMPANY_TRACK_PATH}#t=${token}`)),
      sendJobMail(
        idesieNotifyEmail(),
        newCompanyOfferEmail({ title: r.title, company: r.company, contactName: r.contact_name, contactEmail: r.contact_email }, `${origin}/portal/jobs?open=${id}`),
        r.contact_email
      ),
      sendTelegram(
        [`💼 <b>Nueva oferta de empresa</b>`, `🏢 ${plain(r.company)}`, `📌 ${plain(r.title)}`, `👤 ${plain(r.contact_name)} · ${plain(r.contact_email)}`, 'Está en revisión en la bolsa de empleo.'].join('\n'),
        { label: 'Revisar la oferta', url: `${origin}/portal/jobs?open=${id}` }
      ).catch(() => false),
    ]);
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (e) {
    console.error('[bolsa] oferta de empresa no guardada', e instanceof Error ? e.message : e);
    return NextResponse.json({ error: 'No hemos podido guardar la oferta. Inténtalo de nuevo o escríbenos a info@idesie.com.' }, { status: 500 });
  }
}
