import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { listAdmissions } from '@/lib/admissionsServer';
import { esc } from '@/lib/emailTemplates';
import { gisella } from '@/lib/gisellaSettings';
import { mailStudent } from '@/lib/studentsServer';
import { STUDENT_PATH } from '@/lib/students';

const DAY = 86400000;

/** ¿Toca recordarle sus documentos? Solo a quien los tiene a medias, con `every` días entre avisos y un máximo. */
export function docReminderDue(
  a: { status: string; updatedAt: string; docs: { required: number; uploaded: number } },
  sent: { count: number; at: string | null },
  o: { every: number; max: number },
  now = Date.now(),
): boolean {
  if (a.status !== 'needs_changes' && !(a.status === 'draft' && a.docs.uploaded < a.docs.required)) return false;
  if (sent.count >= o.max) return false;
  const last = Math.max(Date.parse(a.updatedAt) || 0, sent.at ? Date.parse(sent.at) : 0);
  return now - last >= o.every * DAY;
}

export function docReminderEmail(name: string, missing: number, changes: boolean, url: string) {
  const first = name.trim().split(/\s+/)[0] || '';
  const what = changes
    ? 'Hay algo de tu solicitud que tienes que corregir. En tu espacio te decimos qué es.'
    : `Para seguir con tu admisión ${missing === 1 ? 'falta 1 documento' : `faltan ${missing} documentos`}. Puedes subirlos con una foto desde el móvil.`;
  const text = `Hola${first ? `, ${first}` : ''}.\n\n${what}\n\nEntra con tu email en ${url}\n\nSi tienes cualquier duda, responde a este correo.\n\nAdmisiones · IDESIE`;
  const html = text.split('\n\n').map((p) => `<p>${esc(p).replace(esc(url), `<a href="${esc(url)}">${esc(url)}</a>`)}</p>`).join('');
  return { subject: changes ? 'Tu solicitud necesita un cambio · IDESIE' : 'Te falta poco para completar tu solicitud · IDESIE', text, html };
}

type Apps = Awaited<ReturnType<typeof listAdmissions>>['applications'];
const docMail = (a: Apps[number], site: string) => docReminderEmail(a.name, a.docs.required - a.docs.uploaded, a.status === 'needs_changes', `${site.replace(/\/$/, '')}${STUDENT_PATH}`);

/** A quién le toca hoy, con su email ya escrito. */
export async function docCandidates(apps: Apps, ownerId: string, site: string, now = Date.now()) {
  const cfg = gisella();
  const { data, error } = await supabaseAdmin.from('student_applications').select('id, doc_reminders, doc_reminded_at').eq('owner_id', ownerId).in('status', ['draft', 'needs_changes']);
  if (error) throw new Error(error.message);
  const state = new Map((data || []).map((r: any) => [r.id, { count: Number(r.doc_reminders) || 0, at: r.doc_reminded_at as string | null }]));
  return apps.flatMap((app) => {
    const s = state.get(app.id);
    return s && app.email && docReminderDue(app, s, { every: cfg.docsEveryDays, max: cfg.docsMax }, now) ? [{ app, count: s.count, mail: docMail(app, site) }] : [];
  });
}

/** Envía uno a mano, o lo deja pasar si `mail` es null. Se apunta antes de enviar y se deshace si falla. */
export async function sendDocReminder(ownerId: string, appId: string, count: number, mail: { subject: string; text: string; html: string } | null, site: string, now = Date.now()): Promise<'ok' | 'changed' | 'failed'> {
  const app = (await listAdmissions(ownerId)).applications.find((a) => a.id === appId);
  const { data: prev } = await supabaseAdmin.from('student_applications').select('doc_reminded_at').eq('id', appId).eq('owner_id', ownerId).maybeSingle();
  if (!app?.email || !prev) return 'changed';
  const { data: mine } = await supabaseAdmin.from('student_applications').update({ doc_reminders: count + 1, doc_reminded_at: new Date(now).toISOString() }).eq('id', appId).eq('doc_reminders', count).select('id');
  if (!mine?.length) return 'changed';
  if (!mail) return 'ok';
  const base = docMail(app, site);
  try {
    // Sin retocar sale con su formato de siempre
    if ((await mailStudent(app.email, mail.text === base.text.trim() ? { ...base, subject: mail.subject } : mail)) !== false) return 'ok';
  } catch (e) { console.error('Documentos: no se pudo enviar el aviso', e); }
  await supabaseAdmin.from('student_applications').update({ doc_reminders: count, doc_reminded_at: prev.doc_reminded_at }).eq('id', appId).eq('doc_reminders', count + 1);
  return 'failed';
}

/** Recordatorio por email a los alumnos a los que les faltan documentos. Entre 9 y 20 h de Madrid. */
export async function runDocReminders(ownerId: string, site: string, now = Date.now()): Promise<number> {
  const cfg = gisella();
  if (!cfg.docs) return 0;
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', hour: '2-digit', hourCycle: 'h23' }).format(new Date(now)));
  if (hour < 9 || hour >= 20) return 0;
  const [{ applications }, { data }] = await Promise.all([
    listAdmissions(ownerId),
    supabaseAdmin.from('student_applications').select('id, doc_reminders, doc_reminded_at').eq('owner_id', ownerId).in('status', ['draft', 'needs_changes']),
  ]);
  const state = new Map((data || []).map((r: any) => [r.id, { count: Number(r.doc_reminders) || 0, at: r.doc_reminded_at as string | null }]));
  let sent = 0;
  for (const a of applications) {
    const s = state.get(a.id);
    if (!s || !a.email || !docReminderDue(a, s, { every: cfg.docsEveryDays, max: cfg.docsMax }, now)) continue;
    // Se apunta antes de enviar: si algo falla a medias, mejor un aviso menos que dos iguales
    const { data: mine } = await supabaseAdmin.from('student_applications').update({ doc_reminders: s.count + 1, doc_reminded_at: new Date(now).toISOString() }).eq('id', a.id).eq('doc_reminders', s.count).select('id');
    if (!mine?.length) continue;
    await mailStudent(a.email, docReminderEmail(a.name, a.docs.required - a.docs.uploaded, a.status === 'needs_changes', `${site.replace(/\/$/, '')}${STUDENT_PATH}`));
    sent++;
  }
  return sent;
}
