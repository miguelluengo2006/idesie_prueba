import { NextRequest, NextResponse, after } from 'next/server';
import { getClientIp, reportSuspicious } from '@/lib/security';
import { checkRateLimit } from '@/lib/validation';
import { guardJobBoardPost, linkOrigin } from '@/lib/jobBoardServer';
import { agencyOwner } from '@/lib/bookingServer';
import { validateApplicationForm } from '@/lib/students';
import { createApplication, createStudentLoginLink, mailStudent, notifyTeam, openCohorts, studentLoginEmail, upsertStudent } from '@/lib/studentsServer';
import { ONLINE_OPEN } from '@/lib/onlineStatus';
import { siteOf } from '@/lib/studentRoute';

const ANSWER = { ok: true, message: 'Te hemos enviado un email con el enlace para entrar en tu espacio y completar la solicitud. Revisa tu bandeja (y el correo no deseado).' };

// POST /api/students/apply { name, email, phone, country, cohortId, website } → solicitud de plaza desde la web
export async function POST(req: NextRequest) {
  const blocked = await guardJobBoardPost(req);
  if (blocked) return blocked;
  const ip = getClientIp(req.headers);
  const ua = req.headers.get('user-agent');
  if (!checkRateLimit(`alumnos-apply:${ip}`, 5, 60 * 60_000).allowed) {
    await reportSuspicious({ ip, kind: 'rate_limited', path: '/api/students/apply', userAgent: ua });
    return NextResponse.json({ error: 'Has hecho varias solicitudes seguidas. Espera un rato.' }, { status: 429 });
  }
  const body = await req.json().catch(() => null);
  if (body?.website) {
    await reportSuspicious({ ip, kind: 'bot_honeypot', path: '/api/students/apply', userAgent: ua });
    return NextResponse.json(ANSWER);
  }
  const v = validateApplicationForm(body);
  if ('error' in v) return NextResponse.json({ error: v.error }, { status: 400 });
  if (v.values.program === 'mbim-online' && !ONLINE_OPEN) return NextResponse.json({ error: 'El Máster BIM Online todavía no está abierto. Apúntate a la lista en idesie.com/landing y te avisamos.' }, { status: 400 });
  if (body?.privacy !== true) return NextResponse.json({ error: 'Acepta la política de privacidad para continuar.' }, { status: 400 });
  const owner = await agencyOwner();
  if (!owner) return NextResponse.json({ error: 'No disponible' }, { status: 503 });

  const cohorts = await openCohorts(owner.id);
  const cohortId = v.values.program !== 'mbim' ? null : v.values.cohortId && cohorts.some((c) => c.id === v.values.cohortId) ? v.values.cohortId : cohorts[0]?.id || null;
  const origin = linkOrigin(req);
  const site = siteOf(req);
  after(async () => {
    try {
      const student = await upsertStudent(owner.id, v.values);
      const { app, created } = await createApplication(owner.id, student, { cohortId, country: v.values.country, source: 'web', program: v.values.program });
      const link = await createStudentLoginLink(student.id, { ip, origin });
      if (link) await mailStudent(student.email, studentLoginEmail(student.name, link, created, app.program));
      if (created) {
        const cohort = cohorts.find((c) => c.id === cohortId);
        await notifyTeam(site, app.id, `🎓 <b>Nueva solicitud de plaza</b> (${app.program})`, [
          `👤 ${student.name}`,
          `✉️ ${student.email}`,
          student.phone ? `📱 ${student.phone}` : '',
          v.values.country ? `🌍 ${v.values.country}` : '',
          cohort ? `📅 ${cohort.name}` : '',
          app.lead_id ? 'Ya estaba en el CRM como lead.' : 'No estaba en el CRM como lead.',
        ]);
      }
    } catch (e) {
      console.error('[alumnos] solicitud no guardada', e instanceof Error ? e.message : e);
    }
  });
  return NextResponse.json(ANSWER);
}
