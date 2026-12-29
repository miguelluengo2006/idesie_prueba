import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { agencyUser } from '@/lib/routeAuth';
import { getClientIp } from '@/lib/security';
import { linkOrigin } from '@/lib/jobBoardServer';
import { cleanDocChoices, isUuid, validateApplicationForm } from '@/lib/students';
import { createApplication, createStudentLoginLink, mailStudent, setDocsForApplication, studentLoginEmail, upsertStudent } from '@/lib/studentsServer';

// POST /api/admissions/invite { leadId? , name, email, phone, cohortId? } → abre el espacio de alumno y le manda el acceso
export async function POST(req: NextRequest) {
  const auth = await agencyUser(req, { write: true });
  if ('error' in auth) return auth.error;
  const body = await req.json().catch(() => null);
  let src = body;
  let leadId: string | null = null;
  if (isUuid(body?.leadId)) {
    const { data: lead } = await supabaseAdmin.from('leads').select('id, owner_id, name, email, phone, cohort_id').eq('id', body.leadId).maybeSingle();
    if (!lead || lead.owner_id !== auth.ownerId) return NextResponse.json({ error: 'Lead no encontrado' }, { status: 404 });
    leadId = lead.id;
    src = { name: body.name || lead.name, email: body.email || lead.email, phone: body.phone || lead.phone, cohortId: body.cohortId ?? lead.cohort_id, modality: body.modality, program: body.program };
  }
  const v = validateApplicationForm(src);
  if ('error' in v) return NextResponse.json({ error: v.error === 'Escribe un email válido.' ? 'El lead no tiene un email válido: añádelo antes de invitarle.' : v.error }, { status: 400 });
  if (v.values.cohortId) {
    const { data: c } = await supabaseAdmin.from('cohorts').select('owner_id').eq('id', v.values.cohortId).maybeSingle();
    if (c?.owner_id !== auth.ownerId) return NextResponse.json({ error: 'Convocatoria no válida' }, { status: 400 });
  }
  const student = await upsertStudent(auth.ownerId, v.values);
  if (!student.active) return NextResponse.json({ error: 'Este alumno tiene el acceso desactivado.' }, { status: 409 });
  const { app, created } = await createApplication(auth.ownerId, student, { cohortId: v.values.cohortId, source: 'invite', leadId, country: v.values.country, program: v.values.program });
  // Los documentos elegidos para esta persona, antes de mandarle el acceso: lo primero que ve ya es su lista
  const docs = cleanDocChoices(body?.docs);
  if (docs && !(await setDocsForApplication(auth.ownerId, app.id, docs))) return NextResponse.json({ error: 'La solicitud está creada, pero no se han guardado los documentos. Revísalos en su ficha.' }, { status: 500 });
  const link = await createStudentLoginLink(student.id, { ip: getClientIp(req.headers), origin: linkOrigin(req) });
  const sent = link ? await mailStudent(student.email, studentLoginEmail(student.name, link, true, app.program)) : false;
  return NextResponse.json({ ok: true, applicationId: app.id, created, emailed: sent });
}
