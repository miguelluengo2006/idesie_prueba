-- Bolsa de empleo para alumnos y alumni: personas con acceso, ofertas (se crean en el CRM), acceso por enlace
-- de un solo uso enviado al email, sesiones y candidaturas.
-- Idempotente. Solo el servidor accede, con la clave de servicio: RLS activado y sin permisos para anon/authenticated.
-- Los enlaces y las sesiones se guardan como huella SHA-256: con una copia de la base de datos no se puede entrar.

-- 1) Quién puede entrar (se gestiona desde el CRM)
CREATE TABLE IF NOT EXISTS job_board_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE CHECK (email = lower(email) AND length(email) BETWEEN 5 AND 254),
  name TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL DEFAULT 'alumni' CHECK (kind IN ('alumno', 'alumni')),
  program TEXT NOT NULL DEFAULT '',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2) Ofertas
CREATE TABLE IF NOT EXISTS job_offers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL CHECK (length(title) BETWEEN 3 AND 160),
  company TEXT NOT NULL CHECK (length(company) BETWEEN 2 AND 120),
  location TEXT NOT NULL DEFAULT '',
  modality TEXT NOT NULL DEFAULT 'presencial' CHECK (modality IN ('presencial', 'hibrido', 'remoto')),
  contract TEXT NOT NULL DEFAULT '',
  salary TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  requirements TEXT NOT NULL DEFAULT '',
  apply_url TEXT CHECK (apply_url IS NULL OR apply_url ~ '^https://'),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'closed')),
  published_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS job_offers_status_idx ON job_offers (status, published_at DESC);

-- 3) Enlaces de acceso de un solo uso (caducan a los 15 minutos)
CREATE TABLE IF NOT EXISTS job_login_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES job_board_members (id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  remember BOOLEAN NOT NULL DEFAULT FALSE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  ip TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS job_login_tokens_member_idx ON job_login_tokens (member_id, created_at DESC);

-- 4) Sesiones abiertas
CREATE TABLE IF NOT EXISTS job_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES job_board_members (id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  ip TEXT,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS job_sessions_member_idx ON job_sessions (member_id);

-- 5) Candidaturas («Me interesa»): una por persona y oferta
CREATE TABLE IF NOT EXISTS job_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  offer_id UUID NOT NULL REFERENCES job_offers (id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES job_board_members (id) ON DELETE CASCADE,
  message TEXT NOT NULL DEFAULT '' CHECK (length(message) <= 2000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (offer_id, member_id)
);

ALTER TABLE job_board_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE job_offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE job_login_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE job_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE job_applications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON job_board_members, job_offers, job_login_tokens, job_sessions, job_applications FROM anon, authenticated;

-- 6) Ofertas enviadas por empresas desde la web (canal externo): entran «En revisión» y IDESIE las publica.
--    La empresa sigue su oferta con un enlace privado (solo se guarda su huella).
ALTER TABLE job_offers ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'crm' CHECK (source IN ('crm', 'empresa'));
ALTER TABLE job_offers ADD COLUMN IF NOT EXISTS company_cif TEXT NOT NULL DEFAULT '';
ALTER TABLE job_offers ADD COLUMN IF NOT EXISTS company_sector TEXT NOT NULL DEFAULT '';
ALTER TABLE job_offers ADD COLUMN IF NOT EXISTS company_web TEXT NOT NULL DEFAULT '';
ALTER TABLE job_offers ADD COLUMN IF NOT EXISTS contact_name TEXT NOT NULL DEFAULT '';
ALTER TABLE job_offers ADD COLUMN IF NOT EXISTS contact_email TEXT NOT NULL DEFAULT '';
ALTER TABLE job_offers ADD COLUMN IF NOT EXISTS contact_phone TEXT NOT NULL DEFAULT '';
ALTER TABLE job_offers ADD COLUMN IF NOT EXISTS vacancies INTEGER NOT NULL DEFAULT 1 CHECK (vacancies BETWEEN 1 AND 100);
ALTER TABLE job_offers ADD COLUMN IF NOT EXISTS profiles TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE job_offers ADD COLUMN IF NOT EXISTS anonymous BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE job_offers ADD COLUMN IF NOT EXISTS tracking_hash TEXT UNIQUE;
ALTER TABLE job_offers ADD COLUMN IF NOT EXISTS privacy_accepted_at TIMESTAMPTZ;
ALTER TABLE job_offers ADD COLUMN IF NOT EXISTS submit_ip TEXT;
ALTER TABLE job_offers DROP CONSTRAINT IF EXISTS job_offers_status_check;
ALTER TABLE job_offers ADD CONSTRAINT job_offers_status_check CHECK (status IN ('pending', 'draft', 'published', 'closed', 'rejected'));
