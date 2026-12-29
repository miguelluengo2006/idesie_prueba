import type { ApplicationStatus, ProgramId } from '@/lib/students';

/**
 * Una tarjeta por alumno: junta su solicitud y su plan de cuotas (por email) y dice en qué punto está y qué toca.
 * Sin red ni React, para poder probarlo.
 */
export interface AdmissionRow {
  id: string;
  status: ApplicationStatus;
  source: 'web' | 'invite';
  modality: 'presencial' | 'online';
  program?: ProgramId;
  cohortId: string | null;
  leadId: string | null;
  updatedAt: string;
  lastLoginAt?: string | null;
  name: string;
  email: string;
  phone: string;
  docs: { required: number; uploaded: number; approved: number; toReview: number };
  pay: { total: number; paid: number; overdue: number; toConfirm: number };
}
export interface PlanLite {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  status: 'active' | 'completed' | 'cancelled';
  access: 'not_started' | 'open' | 'closed';
  overdue: number;
  shouldClose: boolean;
  shouldOpen: boolean;
  installments: { position: number; status: string; amountCents: number }[];
}
export interface Step {
  label: string;
  state: 'done' | 'now' | 'todo';
}
export interface StudentCard {
  key: string;
  name: string;
  email: string;
  phone: string;
  modality: 'presencial' | 'online';
  cohortId: string | null;
  app: AdmissionRow | null;
  plan: PlanLite | null;
  steps: Step[];
  /** De quién es el siguiente paso */
  turn: 'team' | 'student' | 'none' | 'closed';
  next: string;
  cta: string;
  href: string;
}

const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;
const mail = (s: string) => s.trim().toLowerCase();

function stepsOf(app: AdmissionRow | null, plan: PlanLite | null, online: boolean): Step[] {
  const accepted = !app || app.status === 'accepted';
  const docs = !app || (app.docs.required > 0 ? app.docs.approved >= app.docs.required : accepted);
  const paid = plan ? plan.installments.some((i) => i.status === 'paid') : !!app && app.pay.total > 0 && app.pay.paid >= app.pay.total;
  const list: [string, boolean][] = [['Documentos', docs], ['Admisión', accepted], ['Pago', paid]];
  if (online) list.push(['Campus', plan?.access === 'open']);
  const first = list.findIndex(([, ok]) => !ok);
  return list.map(([label, ok], i) => ({ label, state: ok ? 'done' : i === first ? 'now' : 'todo' }));
}

function nextOf(app: AdmissionRow | null, plan: PlanLite | null): Pick<StudentCard, 'turn' | 'next' | 'cta' | 'href'> {
  const appHref = app ? `/portal/solicitudes?open=${app.id}` : '/portal/cuotas';
  const planHref = plan ? `/portal/cuotas?open=${plan.id}` : '/portal/cuotas';
  const team = (next: string, cta: string, href: string) => ({ turn: 'team' as const, next, cta, href });
  const wait = (next: string, cta = 'Ver ficha', href = appHref) => ({ turn: 'student' as const, next, cta, href });
  if (app && (app.status === 'rejected' || app.status === 'withdrawn')) return { turn: 'closed', next: app.status === 'rejected' ? 'No admitido' : 'Se ha retirado', cta: 'Ver ficha', href: appHref };

  if (app && app.pay.toConfirm > 0) return team('Ha subido el justificante de pago', 'Confirmar pago', appHref);
  const active = plan && plan.status !== 'cancelled' ? plan : null;
  if (active?.installments.some((i) => i.status === 'claimed')) return team('Dice que ha pagado una cuota', 'Confirmar cuota', planHref);
  if (active?.shouldOpen) return team('Ya ha pagado: falta abrirle el campus', 'Abrir campus', planHref);
  if (active?.shouldClose) return team('Lleva una cuota sin pagar', 'Decidir acceso', planHref);
  if (app && app.docs.toReview > 0) return team(`Ha subido ${n(app.docs.toReview, 'documento', 'documentos')}`, 'Revisar', appHref);
  if (app?.status === 'submitted') return team('Ha enviado su solicitud', 'Decidir admisión', appHref);

  if (active && active.overdue > 0) return wait(`${n(active.overdue, 'cuota vencida', 'cuotas vencidas')}`, 'Ver cuotas', planHref);
  if (app && app.pay.overdue > 0) return wait('Tiene un pago vencido');
  if (app?.status === 'needs_changes') return wait('Tiene que corregir algo');
  if (app?.status === 'draft') {
    if (app.source === 'invite' && app.lastLoginAt === null) return wait('Invitado, aún no ha entrado');
    const left = app.docs.required - app.docs.uploaded;
    return wait(left > 0 ? `Le ${left === 1 ? 'falta' : 'faltan'} ${n(left, 'documento', 'documentos')}` : 'Falta que envíe la solicitud');
  }
  if (app?.status === 'accepted' && !active) {
    if (app.pay.total === 0) return app.modality === 'online' ? team('Admitido: falta su plan de cuotas', 'Crear plan', '/portal/cuotas') : team('Admitido: falta crearle el pago', 'Crear pago', appHref);
    if (app.pay.paid < app.pay.total) return wait('Admitido, falta que pague');
  }
  if (active?.status === 'active') return { turn: 'none', next: 'Al día con sus cuotas', cta: 'Ver cuotas', href: planHref };
  return { turn: 'none', next: 'Todo completo', cta: app ? 'Ver ficha' : 'Ver cuotas', href: app ? appHref : planHref };
}

const ORDER = { team: 0, student: 1, none: 2, closed: 3 };

export function studentCards(apps: AdmissionRow[], plans: PlanLite[]): StudentCard[] {
  const live = plans.filter((p) => p.status !== 'cancelled');
  const used = new Set<string>();
  const cards = apps.map((app): StudentCard => {
    const plan = app.status === 'rejected' || app.status === 'withdrawn' ? null : live.find((p) => !used.has(p.id) && mail(p.email) === mail(app.email)) || null;
    if (plan) used.add(plan.id);
    return { key: app.id, name: app.name || app.email, email: app.email, phone: app.phone, modality: app.modality, cohortId: app.cohortId, app, plan, steps: stepsOf(app, plan, app.modality === 'online'), ...nextOf(app, plan) };
  });
  for (const plan of live) {
    if (used.has(plan.id)) continue;
    cards.push({ key: plan.id, name: `${plan.firstName} ${plan.lastName}`.trim() || plan.email, email: plan.email, phone: plan.phone, modality: 'online', cohortId: null, app: null, plan, steps: stepsOf(null, plan, true), ...nextOf(null, plan) });
  }
  return cards.sort((a, b) => ORDER[a.turn] - ORDER[b.turn] || (b.app?.updatedAt || '').localeCompare(a.app?.updatedAt || ''));
}
