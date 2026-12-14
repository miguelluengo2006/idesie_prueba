import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getClientIp, reportSuspicious } from '@/lib/security';
import { checkRateLimit } from '@/lib/validation';
import { offerFromRow } from '@/lib/jobBoard';
import { guardJobBoardPost, offerByTrackingToken } from '@/lib/jobBoardServer';

// POST /api/public/job-offers/track { token, action? } → la empresa ve el estado de su oferta y sus candidaturas,
// y puede cerrarla (action: "close"). El token es el del enlace privado del email.
export async function POST(req: NextRequest) {
  const blocked = await guardJobBoardPost(req);
  if (blocked) return blocked;
  const ip = getClientIp(req.headers);
  if (!checkRateLimit(`seguimiento:${ip}`, 30, 10 * 60_000).allowed) {
    await reportSuspicious({ ip, kind: 'rate_limited', path: '/api/public/job-offers/track', userAgent: req.headers.get('user-agent') });
    return NextResponse.json({ error: 'Demasiadas peticiones. Espera unos minutos.' }, { status: 429 });
  }
  const body = await req.json().catch(() => null);
  const row = await offerByTrackingToken(String(body?.token ?? '')).catch(() => null);
  if (!row) {
    await reportSuspicious({ ip, kind: 'login_failed', path: '/api/public/job-offers/track', userAgent: req.headers.get('user-agent'), detail: 'seguimiento de oferta' });
    return NextResponse.json({ error: 'Este enlace de seguimiento no es válido.' }, { status: 404 });
  }

  if (body?.action === 'close' && (row.status === 'pending' || row.status === 'published' || row.status === 'draft')) {
    await supabaseAdmin.from('job_offers').update({ status: 'closed', updated_at: new Date().toISOString() }).eq('id', row.id);
    row.status = 'closed';
  }

  const o = offerFromRow(row);
  const { data: apps } = await supabaseAdmin
    .from('job_applications')
    .select('message, created_at, job_board_members(name, email, kind, program)')
    .eq('offer_id', o.id)
    .order('created_at', { ascending: false });
  const res = NextResponse.json({
    offer: { title: o.title, company: o.company, status: o.status, createdAt: o.createdAt, publishedAt: o.publishedAt, expiresAt: o.expiresAt, anonymous: o.anonymous },
    applications: (apps || []).map((a: any) => ({
      name: a.job_board_members?.name || '',
      email: a.job_board_members?.email || '',
      kind: a.job_board_members?.kind || '',
      program: a.job_board_members?.program || '',
      message: a.message,
      createdAt: a.created_at,
    })),
  });
  res.headers.set('Cache-Control', 'no-store');
  return res;
}
