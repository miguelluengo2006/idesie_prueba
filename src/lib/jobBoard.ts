/**
 * Bolsa de empleo: piezas puras (sin base de datos ni criptografía), compartidas por la web, el CRM y los tests.
 * Generar y comprobar tokens va en jobBoardServer.ts (solo servidor).
 *
 * Seguridad del acceso:
 * - Sin contraseñas: se entra con un enlace de un solo uso que llega al email y caduca a los 15 minutos.
 * - El enlace y la sesión son 32 bytes aleatorios; en la base de datos solo se guarda su huella SHA-256.
 * - La sesión va en una cookie __Host- (HttpOnly, Secure, SameSite=Lax, solo este dominio): el JavaScript de la
 *   página no puede leerla y no viaja a otros sitios.
 */

export const SESSION_COOKIE = '__Host-idesie_bolsa';
export const LOGIN_TOKEN_TTL_MS = 15 * 60_000;
/** Con «Recordarme» la sesión dura 30 días; sin él, 12 horas. */
export const SESSION_TTL_MS = { remember: 30 * 24 * 3600_000, short: 12 * 3600_000 } as const;

export const JOB_BOARD_PATH = '/alumni/bolsa-de-empleo';
export const OFFERS_PATH = `${JOB_BOARD_PATH}/ofertas`;
export const ENTER_PATH = `${JOB_BOARD_PATH}/entrar`;

/** Un token bien formado: 43 caracteres base64url. Lo demás se descarta sin consultar la base de datos. */
export const isWellFormedToken = (t: unknown): t is string => typeof t === 'string' && /^[A-Za-z0-9_-]{43}$/.test(t);

export const normalizeEmail = (email: unknown) => (typeof email === 'string' ? email.trim().toLowerCase() : '');

/* ── Ofertas ─────────────────────────────────────────────────────────────── */

export type OfferStatus = 'pending' | 'draft' | 'published' | 'closed' | 'rejected';
export type OfferModality = 'presencial' | 'hibrido' | 'remoto';

export const MODALITY_LABEL: Record<OfferModality, string> = { presencial: 'Presencial', hibrido: 'Híbrido', remoto: 'En remoto' };
export const STATUS_LABEL: Record<OfferStatus, string> = {
  pending: 'En revisión',
  draft: 'Borrador',
  published: 'Publicada',
  closed: 'Cerrada',
  rejected: 'Rechazada',
};

/** Opciones del formulario de empresas (diseño «Canal de ofertas externas»). */
export const COMPANY_SECTORS = ['Constructora', 'Ingeniería', 'Arquitectura', 'Consultoría', 'Promotora / Property', 'Otro'] as const;
export const CONTRACT_TYPES = ['Indefinido', 'Temporal', 'Prácticas', 'Freelance'] as const;
export const TARGET_PROFILES = ['BIM Manager', 'BIM Coordinator', 'BIM Design Manager', 'Modelador BIM', 'Project Manager', 'Instalaciones / MEP', 'Prácticas'] as const;

/** Nombre que ven los alumnos: las empresas pueden publicar de forma anónima. */
export const publicCompanyName = (o: Pick<JobOffer, 'company' | 'anonymous'>) => (o.anonymous ? 'Empresa confidencial' : o.company);

export interface JobOffer {
  id: string;
  title: string;
  company: string;
  location: string;
  modality: OfferModality;
  contract: string;
  salary: string;
  description: string;
  requirements: string;
  applyUrl: string | null;
  status: OfferStatus;
  publishedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
  /** «crm» si la creó IDESIE; «empresa» si llegó por el formulario público */
  source: 'crm' | 'empresa';
  vacancies: number;
  profiles: string[];
  anonymous: boolean;
  /** Datos de la empresa y su contacto (solo CRM; nunca se envían a los alumnos) */
  companyInfo: { cif: string; sector: string; web: string; contactName: string; contactEmail: string; contactPhone: string };
}

export function offerFromRow(r: Record<string, any>): JobOffer {
  return {
    id: r.id,
    title: r.title,
    company: r.company,
    location: r.location ?? '',
    modality: r.modality,
    contract: r.contract ?? '',
    salary: r.salary ?? '',
    description: r.description ?? '',
    requirements: r.requirements ?? '',
    applyUrl: r.apply_url ?? null,
    status: r.status,
    publishedAt: r.published_at ?? null,
    expiresAt: r.expires_at ?? null,
    createdAt: r.created_at,
    source: r.source === 'empresa' ? 'empresa' : 'crm',
    vacancies: Number(r.vacancies) || 1,
    profiles: Array.isArray(r.profiles) ? r.profiles : [],
    anonymous: !!r.anonymous,
    companyInfo: {
      cif: r.company_cif ?? '',
      sector: r.company_sector ?? '',
      web: r.company_web ?? '',
      contactName: r.contact_name ?? '',
      contactEmail: r.contact_email ?? '',
      contactPhone: r.contact_phone ?? '',
    },
  };
}

/** Lo que pueden ver los alumnos de una oferta: sin datos de contacto ni CIF, y con el nombre anónimo si toca. */
export function publicOffer(o: JobOffer) {
  const { companyInfo: _hidden, ...rest } = o;
  return { ...rest, company: publicCompanyName(o) };
}

const clean = (v: unknown, max: number) =>
  typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max) : '';

/** Valida lo que llega del CRM y lo convierte en fila. `now` se inyecta para los tests. */
export function offerRowFromBody(
  body: any,
  now = new Date()
): { row: Record<string, unknown> } | { error: string } {
  if (!body || typeof body !== 'object') return { error: 'Datos no válidos' };
  const title = clean(body.title, 160);
  const company = clean(body.company, 120);
  if (title.length < 3) return { error: 'El puesto necesita un título.' };
  if (company.length < 2) return { error: 'Indica la empresa.' };
  const modality = body.modality as OfferModality;
  if (!(modality in MODALITY_LABEL)) return { error: 'Modalidad no válida.' };
  const status = (body.status ?? 'draft') as OfferStatus;
  if (!(status in STATUS_LABEL)) return { error: 'Estado no válido.' };

  let applyUrl: string | null = null;
  const rawUrl = clean(body.applyUrl, 500);
  if (rawUrl) {
    try {
      const u = new URL(rawUrl);
      if (u.protocol !== 'https:') return { error: 'El enlace para inscribirse debe empezar por https://' };
      applyUrl = u.toString();
    } catch {
      return { error: 'El enlace para inscribirse no es una dirección válida.' };
    }
  }

  let expiresAt: string | null = null;
  if (body.expiresAt) {
    const d = new Date(body.expiresAt);
    if (Number.isNaN(d.getTime())) return { error: 'Fecha de cierre no válida.' };
    expiresAt = d.toISOString();
  }

  return {
    row: {
      title,
      company,
      location: clean(body.location, 120),
      modality,
      contract: clean(body.contract, 120),
      salary: clean(body.salary, 120),
      description: clean(body.description, 8000),
      requirements: clean(body.requirements, 4000),
      apply_url: applyUrl,
      status,
      expires_at: expiresAt,
      updated_at: now.toISOString(),
    },
  };
}

/** Una oferta se ve en la bolsa si está publicada y no ha pasado su fecha de cierre. */
export const isOfferVisible = (o: Pick<JobOffer, 'status' | 'expiresAt'>, now = new Date()) =>
  o.status === 'published' && (!o.expiresAt || new Date(o.expiresAt) > now);

/* ── Personas con acceso ─────────────────────────────────────────────────── */

export interface JobMember {
  id: string;
  email: string;
  name: string;
  kind: 'alumno' | 'alumni';
  program: string;
  active: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export function memberFromRow(r: Record<string, any>): JobMember {
  return {
    id: r.id,
    email: r.email,
    name: r.name ?? '',
    kind: r.kind,
    program: r.program ?? '',
    active: !!r.active,
    lastLoginAt: r.last_login_at ?? null,
    createdAt: r.created_at,
  };
}

const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]{1,64}@[a-z0-9.-]+\.[a-z]{2,}$/i;

/**
 * Lista pegada desde Excel o un correo: una persona por línea, «email», «email; nombre» o «Nombre <email>».
 * Devuelve las válidas (sin repetir) y las líneas que no se entienden.
 */
export function parseMemberList(text: string): { members: { email: string; name: string }[]; invalid: string[] } {
  const seen = new Set<string>();
  const members: { email: string; name: string }[] = [];
  const invalid: string[] = [];
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const angle = line.match(/^(.*)<([^>]+)>\s*$/);
    let email = '';
    let name = '';
    if (angle) {
      email = angle[2];
      name = angle[1];
    } else {
      const parts = line.split(/[;,\t]/).map((p) => p.trim());
      const idx = parts.findIndex((p) => p.includes('@'));
      email = idx >= 0 ? parts[idx] : '';
      name = parts.filter((_, i) => i !== idx).join(' ');
    }
    email = normalizeEmail(email);
    if (!EMAIL_RE.test(email) || email.length > 254) {
      invalid.push(line.slice(0, 120));
      continue;
    }
    if (seen.has(email)) continue;
    seen.add(email);
    members.push({ email, name: clean(name.replace(/["']/g, ''), 120) });
  }
  return { members, invalid };
}

/* ── Canal de empresas ───────────────────────────────────────────────────── */

const MODALITY_FROM_FORM: Record<string, OfferModality> = { presencial: 'presencial', hibrido: 'hibrido', hibrida: 'hibrido', remoto: 'remoto', remota: 'remoto' };

/**
 * Valida la oferta que envía una empresa desde la web (sin cuenta). Todo lo que llega se trata como no fiable:
 * longitudes máximas, listas cerradas, sin caracteres de control y enlaces solo http(s).
 * Devuelve la fila para job_offers (en revisión) o el primer error en lenguaje claro.
 */
export function companyOfferFromBody(body: any, now = new Date()): { row: Record<string, unknown>; contactEmail: string } | { error: string } {
  if (!body || typeof body !== 'object') return { error: 'Datos no válidos.' };
  const company = clean(body.company, 120);
  const cif = clean(body.cif, 20).toUpperCase().replace(/\s|-/g, '');
  const sector = clean(body.sector, 40);
  const contactName = clean(body.contactName, 120);
  const contactEmail = normalizeEmail(clean(body.contactEmail, 254));
  const contactPhone = clean(body.contactPhone, 25);
  const title = clean(body.title, 160);
  const description = clean(body.description, 8000);

  if (company.length < 2) return { error: 'Indica el nombre de la empresa.' };
  if (!/^[A-Z0-9]{5,20}$/.test(cif)) return { error: 'Revisa el CIF (solo letras y números).' };
  if (!(COMPANY_SECTORS as readonly string[]).includes(sector)) return { error: 'Elige el sector.' };
  if (contactName.length < 3) return { error: 'Indica el nombre de la persona de contacto.' };
  if (!EMAIL_RE.test(contactEmail)) return { error: 'Revisa el email de contacto.' };
  if (contactPhone && !/^[+()\d\s.-]{6,25}$/.test(contactPhone)) return { error: 'Revisa el teléfono.' };
  if (title.length < 3) return { error: 'Indica el puesto.' };
  if (description.length < 30) return { error: 'Describe el puesto y sus funciones (al menos un par de frases).' };
  if (body.privacy !== true) return { error: 'Tienes que aceptar la política de privacidad.' };

  const modality = MODALITY_FROM_FORM[clean(body.modality, 20).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')];
  if (!modality) return { error: 'Elige la modalidad.' };
  const contract = clean(body.contract, 40);
  if (!(CONTRACT_TYPES as readonly string[]).includes(contract)) return { error: 'Elige el tipo de contrato.' };
  const vacancies = Number(body.vacancies);
  if (!Number.isInteger(vacancies) || vacancies < 1 || vacancies > 100) return { error: 'El número de vacantes debe estar entre 1 y 100.' };

  let web = clean(body.web, 300);
  if (web) {
    if (!/^https?:\/\//i.test(web)) web = `https://${web}`;
    try {
      const u = new URL(web);
      if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.')) throw new Error();
      web = u.toString();
    } catch {
      return { error: 'Revisa la web de la empresa.' };
    }
  }

  let expiresAt: string | null = null;
  if (body.expiresAt) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(body.expiresAt))) return { error: 'Revisa la fecha límite.' };
    const d = new Date(`${body.expiresAt}T23:59:00+01:00`);
    if (Number.isNaN(d.getTime()) || d <= now) return { error: 'La fecha límite tiene que ser futura.' };
    if (d.getTime() - now.getTime() > 366 * 24 * 3600_000) return { error: 'La fecha límite no puede ser de dentro de más de un año.' };
    expiresAt = d.toISOString();
  }

  const profiles = Array.isArray(body.profiles)
    ? [...new Set(body.profiles.filter((p: unknown) => (TARGET_PROFILES as readonly string[]).includes(p as string)) as string[])]
    : [];

  return {
    contactEmail,
    row: {
      source: 'empresa',
      status: 'pending',
      title,
      company,
      company_cif: cif,
      company_sector: sector,
      company_web: web,
      contact_name: contactName,
      contact_email: contactEmail,
      contact_phone: contactPhone,
      location: clean(body.location, 120),
      modality,
      contract,
      vacancies,
      salary: clean(body.salary, 120),
      description,
      requirements: clean(body.requirements, 4000),
      profiles,
      anonymous: body.anonymous === true,
      expires_at: expiresAt,
      privacy_accepted_at: now.toISOString(),
      updated_at: now.toISOString(),
    },
  };
}
