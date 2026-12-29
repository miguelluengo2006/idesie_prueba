/**
 * Espacio de alumnos: piezas puras (sin base de datos ni red), compartidas por la web, el CRM y los tests.
 * Solicitud de plaza al Máster BIM (presencial u online) → documentación → revisión del equipo → pagos.
 */

export const STUDENT_SESSION_COOKIE = '__Host-idesie_alumno';
export const STUDENT_LOGIN_TTL_MS = 30 * 60_000;
export const STUDENT_SESSION_TTL_MS = 30 * 24 * 3600_000;

export const STUDENT_PATH = '/alumnos';
export const STUDENT_ENTER_PATH = `${STUDENT_PATH}/entrar`;
export const STUDENT_APP_PATH = `${STUDENT_PATH}/mi-solicitud`;
export const STUDENT_FORM_PATH = `${STUDENT_APP_PATH}/inscripcion`;
export const STUDENT_PAY_PATH = `${STUDENT_APP_PATH}/pagos`;
export const STUDENT_MASTER_PATH = `${STUDENT_APP_PATH}/master`;
export const STUDENT_PASSWORD_PATH = `${STUDENT_APP_PATH}/contrasena`;

export const DEFAULT_PROGRAM = 'Máster BIM Full Time (presencial)';
export const ONLINE_PROGRAM = 'Máster BIM Online';
export const CAMPUS_URL = 'https://aula.idesie.com/';
export type Modality = 'presencial' | 'online';
export const modalityOf = (program: string): Modality => (/online/i.test(program) ? 'online' : 'presencial');
export type ProgramId = 'mbim' | 'mbbe' | 'mbim-online';
/** Los másteres para los que se puede pedir plaza. El texto es el que se guarda en la solicitud. */
export const PROGRAMS: Record<ProgramId, { program: string; short: string }> = {
  mbim: { program: DEFAULT_PROGRAM, short: 'MBIM presencial' },
  mbbe: { program: 'Máster BIM & Building Engineering (presencial)', short: 'MBBE presencial' },
  'mbim-online': { program: ONLINE_PROGRAM, short: 'MBIM online' },
};
export const isProgramId = (v: unknown): v is ProgramId => typeof v === 'string' && Object.hasOwn(PROGRAMS, v);
export const programIdOf = (program: string): ProgramId => (modalityOf(program) === 'online' ? 'mbim-online' : /building engineering|mbbe/i.test(program) ? 'mbbe' : 'mbim');
export const programOf = (m: Modality) => (m === 'online' ? ONLINE_PROGRAM : DEFAULT_PROGRAM);
/**
 * Los documentos que se piden en esa solicitud. Si el equipo los ha elegido para esa persona (doc_ids), exactamente esos
 * y en ese orden; si no, los de la lista general de su modalidad.
 */
export function reqsFor<T extends { id: string; required?: boolean; modality?: string; active?: boolean; application_id?: string | null }>(all: T[], app: { program: string; doc_ids?: string[] | null; required_ids?: string[] | null }): T[] {
  // Obligatorio u opcional también se puede decidir para esa persona
  const own = (r: T): T => (app.required_ids ? { ...r, required: app.required_ids.includes(r.id) } : r);
  if (app.doc_ids) return app.doc_ids.map((id) => all.find((r) => r.id === id)).filter((r): r is T => !!r).map((r) => own({ ...r, active: true }));
  return all.filter((r) => r.active !== false && !r.application_id && (!r.modality || r.modality === 'all' || r.modality === modalityOf(app.program))).map(own);
}

/** La lista que manda el CRM: documentos existentes (id) o nuevos (texto), sin repetir. null si no es una lista. */
export function cleanDocChoices(input: unknown): { id: string | null; label: string; required: boolean }[] | null {
  if (!Array.isArray(input)) return null;
  const seen = new Set<string>();
  const out: { id: string | null; label: string; required: boolean }[] = [];
  for (const d of input.slice(0, 40)) {
    const id = isUuid(d?.id) ? d.id : null;
    const label = String(d?.label ?? '').trim().slice(0, 120);
    const key = id || label.toLowerCase();
    if ((!id && label.length < 2) || seen.has(key)) continue;
    seen.add(key);
    out.push({ id, label, required: d?.required !== false });
  }
  return out;
}
export const STORAGE_BUCKET = 'student-docs';
export const MAX_FILE_BYTES = 15 * 1024 * 1024;
export const ALLOWED_MIME: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heif',
};

export type ApplicationStatus = 'draft' | 'submitted' | 'needs_changes' | 'accepted' | 'rejected' | 'withdrawn';
export const APPLICATION_STATUSES: ApplicationStatus[] = ['draft', 'submitted', 'needs_changes', 'accepted', 'rejected', 'withdrawn'];

/** Cómo lo ve el equipo en el CRM. */
export const STATUS_TEAM_LABEL: Record<ApplicationStatus, string> = {
  draft: 'Completando',
  submitted: 'Por revisar',
  needs_changes: 'Faltan cambios',
  accepted: 'Admitido',
  rejected: 'No admitido',
  withdrawn: 'Retirada',
};

/** Cómo lo ve el alumno en su espacio. */
export const STATUS_STUDENT_LABEL: Record<ApplicationStatus, string> = {
  draft: 'Completa tu solicitud',
  submitted: 'En revisión',
  needs_changes: 'Revisa lo que te pedimos',
  accepted: 'Admitido',
  rejected: 'Solicitud cerrada',
  withdrawn: 'Solicitud retirada',
};

export type DocStatus = 'pending' | 'approved' | 'rejected' | 'replaced';
export const DOC_STATUS_LABEL: Record<DocStatus, string> = { pending: 'Por revisar', approved: 'Validado', rejected: 'Hay que cambiarlo', replaced: 'Sustituido' };

export type PaymentStatus = 'pending' | 'receipt_uploaded' | 'paid' | 'cancelled';
export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  pending: 'Pendiente',
  receipt_uploaded: 'Justificante enviado',
  paid: 'Pagado',
  cancelled: 'Anulado',
};

export const isApplicationStatus = (v: unknown): v is ApplicationStatus => typeof v === 'string' && (APPLICATION_STATUSES as string[]).includes(v);
export const isStudentToken = (t: unknown): t is string => typeof t === 'string' && /^[A-Za-z0-9_-]{43}$/.test(t);
export const isUuid = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

export interface DocRequirement {
  id: string;
  label: string;
  help: string;
  required: boolean;
  position: number;
  active: boolean;
  /** A quién se le pide: a todos o solo a una modalidad */
  modality?: 'all' | Modality;
  /** «form»: no se sube, se rellena en la web (la solicitud de inscripción) */
  kind?: 'file' | 'form';
  /** Solo de esa persona (no sale en la lista general) */
  application_id?: string | null;
}

export interface StudentDocument {
  id: string;
  requirement_id: string | null;
  label: string;
  file_name: string;
  mime: string;
  size_bytes: number;
  status: DocStatus;
  review_note: string;
  created_at: string;
  reviewed_at: string | null;
}

export interface StudentPayment {
  id: string;
  concept: string;
  amount_cents: number;
  due_date: string | null;
  reference: string;
  status: PaymentStatus;
  method: 'flywire' | 'transfer' | 'other' | null;
  receipt_name: string | null;
  paid_at: string | null;
  created_at: string;
}

/** El documento vigente de cada requisito: el último subido que no esté sustituido. */
export function currentDocFor(reqId: string, docs: StudentDocument[]): StudentDocument | null {
  return docs.filter((d) => d.requirement_id === reqId && d.status !== 'replaced').sort((a, b) => b.created_at.localeCompare(a.created_at))[0] || null;
}

export interface DocsProgress {
  required: number;
  uploaded: number;
  approved: number;
  rejected: number;
  /** Requisitos obligatorios sin documento o con el documento rechazado */
  missing: DocRequirement[];
  complete: boolean;
}

export function docsProgress(reqs: DocRequirement[], docs: StudentDocument[]): DocsProgress {
  const required = reqs.filter((r) => r.active && r.required);
  let uploaded = 0;
  let approved = 0;
  let rejected = 0;
  const missing: DocRequirement[] = [];
  for (const r of required) {
    const d = currentDocFor(r.id, docs);
    if (!d) {
      missing.push(r);
      continue;
    }
    uploaded++;
    if (d.status === 'approved') approved++;
    if (d.status === 'rejected') {
      rejected++;
      missing.push(r);
    }
  }
  return { required: required.length, uploaded, approved, rejected, missing, complete: reqs.some((r) => r.active) && missing.length === 0 };
}

/** Puede enviarla a revisión: está completando o corrigiendo y no le falta nada obligatorio. */
export function canSubmit(status: ApplicationStatus, progress: DocsProgress, noDocs = false): boolean {
  return (status === 'draft' || status === 'needs_changes') && (progress.complete || noDocs);
}

export interface ApplicationStep {
  label: string;
  state: 'done' | 'now' | 'todo';
  text: string;
}

/** Los tres pasos de la candidatura, como los ve el alumno. Vacío si la ha retirado. */
export function applicationSteps(status: ApplicationStatus, docs: DocsProgress, noDocs = false): ApplicationStep[] {
  if (status === 'withdrawn') return [];
  const step = (label: string, state: ApplicationStep['state'], text: string) => ({ label, state, text });
  if (status === 'draft' || status === 'needs_changes') {
    const text = status === 'needs_changes' ? 'Tienes algo que corregir' : noDocs || docs.complete ? 'Falta que la envíes' : docs.required ? `${docs.uploaded} de ${docs.required} ${docs.required === 1 ? 'obligatorio' : 'obligatorios'}` : 'Preparando la lista';
    return [step('Documentación', 'now', text), step('Revisión', 'todo', 'Cuando la envíes'), step('Decisión', 'todo', 'Te avisamos por email')];
  }
  const sent = step('Documentación', 'done', 'Enviada');
  if (status === 'submitted') return [sent, step('Revisión', 'now', 'Admisiones la está revisando'), step('Decisión', 'todo', 'Te avisamos por email')];
  return [sent, step('Revisión', 'done', 'Revisada'), step('Decisión', 'done', status === 'accepted' ? 'Admitido' : 'Solicitud cerrada')];
}

/** El alumno puede subir o cambiar documentos mientras la solicitud no esté cerrada. */
export const canEditDocs = (status: ApplicationStatus) => status === 'draft' || status === 'needs_changes' || status === 'submitted' || status === 'accepted';

export interface PaymentsSummary {
  totalCents: number;
  paidCents: number;
  pendingCents: number;
  /** Pagos pendientes cuya fecha límite ya ha pasado */
  overdue: number;
  awaitingConfirmation: number;
  next: StudentPayment | null;
}

export function paymentsSummary(payments: StudentPayment[], today: string): PaymentsSummary {
  const live = payments.filter((p) => p.status !== 'cancelled');
  const open = live.filter((p) => p.status !== 'paid');
  const sorted = [...open].sort((a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999') || a.created_at.localeCompare(b.created_at));
  return {
    totalCents: live.reduce((s, p) => s + p.amount_cents, 0),
    paidCents: live.filter((p) => p.status === 'paid').reduce((s, p) => s + p.amount_cents, 0),
    pendingCents: open.reduce((s, p) => s + p.amount_cents, 0),
    overdue: open.filter((p) => p.status === 'pending' && p.due_date && p.due_date < today).length,
    awaitingConfirmation: open.filter((p) => p.status === 'receipt_uploaded').length,
    next: sorted[0] || null,
  };
}

/** Referencia del pago para Flywire y la transferencia: MAT-AAAAAA-N (corta, legible y única por solicitud). */
export function paymentReference(applicationId: string, n: number): string {
  return `MAT-${applicationId.replace(/-/g, '').slice(0, 8).toUpperCase()}-${n}`;
}

export const isPaymentReference = (v: unknown): v is string => typeof v === 'string' && /^MAT-[A-Z0-9-]{6,40}$/.test(v);

export function formatEurCents(cents: number): string {
  return new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', useGrouping: 'always' as any, minimumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100);
}

/** Importe escrito por el equipo («1.500», «1500,50», «1500.5») a céntimos. null si no es válido. */
export function parseEurToCents(input: unknown): number | null {
  if (typeof input === 'number') return Number.isFinite(input) && input > 0 ? Math.round(input * 100) : null;
  if (typeof input !== 'string') return null;
  let s = input.trim().replace(/\s|€/g, '');
  if (!s) return null;
  if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  else s = s.replace(/,/g, '');
  const n = Number(s);
  if (!Number.isFinite(n) || n <= 0 || n > 200000) return null;
  return Math.round(n * 100);
}

/** Nombre de archivo seguro para guardar (el original se conserva aparte para mostrarlo). */
export function safeFileName(name: unknown): string {
  const base = String(name || 'documento')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '');
  return (base || 'documento').slice(0, 80);
}

export function validateUpload(file: { size: number; type: string; name: string }): string | null {
  if (!file || !file.size) return 'El archivo está vacío.';
  if (file.size > MAX_FILE_BYTES) return 'El archivo pesa más de 15 MB. Prueba a comprimirlo o a escanearlo en menos resolución.';
  if (!ALLOWED_MIME[file.type]) return 'Sube el documento en PDF o en imagen (JPG, PNG o HEIC).';
  return null;
}

/** Validación del formulario «Solicitar plaza». */
export function validateApplicationForm(b: any): { values: { name: string; email: string; phone: string; country: string; cohortId: string | null; modality: Modality; program: ProgramId } } | { error: string } {
  const name = String(b?.name ?? '').trim().slice(0, 160);
  const email = String(b?.email ?? '').trim().toLowerCase();
  const phone = String(b?.phone ?? '').trim().slice(0, 40);
  const country = String(b?.country ?? '').trim().slice(0, 80);
  const program: ProgramId = isProgramId(b?.program) ? b.program : b?.modality === 'online' ? 'mbim-online' : 'mbim';
  const modality = modalityOf(PROGRAMS[program].program);
  // Las convocatorias son del MBIM presencial
  const cohortId = program === 'mbim' && isUuid(b?.cohortId) ? b.cohortId : null;
  if (name.length < 3) return { error: 'Escribe tu nombre y apellidos.' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 254) return { error: 'Escribe un email válido.' };
  if (phone.replace(/\D/g, '').length < 7) return { error: 'Escribe tu teléfono con el prefijo de tu país.' };
  return { values: { name, email, phone, country, cohortId, modality, program } };
}

/** Etapa del lead en el CRM según la solicitud y los pagos (nunca baja de etapa: lo decide quien llama). */
export function leadStatusFor(app: { status: ApplicationStatus }, pay: PaymentsSummary): 'admission' | 'enrolled' | 'paid' | null {
  if (app.status === 'rejected' || app.status === 'withdrawn') return null;
  if (pay.totalCents > 0 && pay.paidCents >= pay.totalCents) return 'paid';
  if (pay.paidCents > 0) return 'enrolled';
  if (app.status === 'submitted' || app.status === 'needs_changes' || app.status === 'accepted') return 'admission';
  return null;
}

/** Ruta de un archivo subido por el alumno: siempre dentro de la carpeta de su solicitud. */
export function uploadPath(applicationId: string, kind: 'doc' | 'receipt', id: string, mime: string): string {
  return `${applicationId}/${kind === 'receipt' ? 'pagos/' : ''}${id}.${ALLOWED_MIME[mime]}`;
}

export function isOwnUploadPath(path: unknown, applicationId: string, kind: 'doc' | 'receipt'): path is string {
  if (typeof path !== 'string') return false;
  const ext = Object.values(ALLOWED_MIME).join('|');
  const re = kind === 'receipt'
    ? new RegExp(`^${applicationId}/pagos/[0-9a-f-]{36}\\.(${ext})$`)
    : new RegExp(`^${applicationId}/[0-9a-f-]{36}\\.(${ext})$`);
  return re.test(path);
}
