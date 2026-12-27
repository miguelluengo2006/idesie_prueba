-- Espacio de alumnos: solicitudes de plaza al Máster BIM presencial, documentación y pagos.
-- Idempotente. Solo el servidor accede, con la clave de servicio: RLS activado y sin políticas para anon/authenticated.
-- Los enlaces de acceso y las sesiones se guardan como huella SHA-256. Los documentos van a un bucket privado y
-- solo se ven con enlaces firmados de pocos minutos que genera el servidor.

-- 1) Personas con acceso al espacio (una por email)
CREATE TABLE IF NOT EXISTS students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL,
  email TEXT NOT NULL UNIQUE CHECK (email = lower(email) AND length(email) BETWEEN 5 AND 254),
  name TEXT NOT NULL DEFAULT '' CHECK (length(name) <= 160),
  phone TEXT NOT NULL DEFAULT '' CHECK (length(phone) <= 40),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2) Solicitudes de plaza (una persona puede tener varias a lo largo del tiempo, una por convocatoria)
CREATE TABLE IF NOT EXISTS student_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL,
  student_id UUID NOT NULL REFERENCES students (id) ON DELETE CASCADE,
  lead_id UUID REFERENCES leads (id) ON DELETE SET NULL,
  cohort_id UUID REFERENCES cohorts (id) ON DELETE SET NULL,
  program TEXT NOT NULL DEFAULT 'Máster BIM Full Time (presencial)' CHECK (length(program) <= 160),
  country TEXT NOT NULL DEFAULT '' CHECK (length(country) <= 80),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'submitted', 'needs_changes', 'accepted', 'rejected', 'withdrawn')),
  source TEXT NOT NULL DEFAULT 'web' CHECK (source IN ('web', 'invite')),
  team_notes TEXT NOT NULL DEFAULT '',
  submitted_at TIMESTAMPTZ,
  decided_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS student_applications_owner_idx ON student_applications (owner_id, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS student_applications_student_idx ON student_applications (student_id, created_at DESC);
-- Una solicitud abierta por persona y convocatoria
CREATE UNIQUE INDEX IF NOT EXISTS student_applications_one_open_idx
  ON student_applications (student_id, cohort_id) WHERE status NOT IN ('rejected', 'withdrawn');

-- 3) Documentos que se piden (los define el equipo desde el CRM)
CREATE TABLE IF NOT EXISTS student_doc_requirements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL,
  label TEXT NOT NULL CHECK (length(label) BETWEEN 2 AND 120),
  help TEXT NOT NULL DEFAULT '' CHECK (length(help) <= 600),
  required BOOLEAN NOT NULL DEFAULT TRUE,
  position INTEGER NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS student_doc_requirements_owner_idx ON student_doc_requirements (owner_id, active, position);

-- 4) Documentos subidos
CREATE TABLE IF NOT EXISTS student_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL REFERENCES student_applications (id) ON DELETE CASCADE,
  requirement_id UUID REFERENCES student_doc_requirements (id) ON DELETE SET NULL,
  label TEXT NOT NULL DEFAULT '' CHECK (length(label) <= 120),
  storage_path TEXT NOT NULL UNIQUE,
  file_name TEXT NOT NULL CHECK (length(file_name) <= 200),
  mime TEXT NOT NULL,
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'replaced')),
  review_note TEXT NOT NULL DEFAULT '' CHECK (length(review_note) <= 600),
  reviewed_by TEXT,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS student_documents_app_idx ON student_documents (application_id, created_at DESC);

-- 5) Pagos de cada solicitud (el equipo crea los conceptos e importes; el alumno paga por Flywire o transferencia)
CREATE TABLE IF NOT EXISTS student_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL REFERENCES student_applications (id) ON DELETE CASCADE,
  concept TEXT NOT NULL CHECK (length(concept) BETWEEN 2 AND 120),
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  due_date DATE,
  reference TEXT NOT NULL UNIQUE CHECK (reference ~ '^MAT-[A-Z0-9-]{6,40}$'),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'receipt_uploaded', 'paid', 'cancelled')),
  method TEXT CHECK (method IS NULL OR method IN ('flywire', 'transfer', 'other')),
  receipt_path TEXT,
  receipt_name TEXT,
  provider_ref TEXT,
  provider_status TEXT,
  paid_at TIMESTAMPTZ,
  confirmed_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS student_payments_app_idx ON student_payments (application_id, due_date NULLS LAST, created_at);

-- 6) Ajustes del espacio (datos para la transferencia, que escribe el equipo)
CREATE TABLE IF NOT EXISTS student_settings (
  owner_id UUID PRIMARY KEY,
  transfer_details TEXT NOT NULL DEFAULT '' CHECK (length(transfer_details) <= 1500),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7) Enlaces de acceso de un solo uso y sesiones (mismo sistema que la bolsa de empleo)
CREATE TABLE IF NOT EXISTS student_login_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES students (id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  remember BOOLEAN NOT NULL DEFAULT TRUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  ip TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS student_login_tokens_student_idx ON student_login_tokens (student_id, created_at DESC);

CREATE TABLE IF NOT EXISTS student_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES students (id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  ip TEXT,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS student_sessions_student_idx ON student_sessions (student_id);

ALTER TABLE students ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_doc_requirements ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_login_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_sessions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON students, student_applications, student_doc_requirements, student_documents, student_payments,
  student_settings, student_login_tokens, student_sessions FROM anon, authenticated;

-- 8) Bucket privado para documentos y justificantes (15 MB por archivo; PDF e imágenes)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('student-docs', 'student-docs', FALSE, 15728640,
  ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'])
ON CONFLICT (id) DO UPDATE SET public = FALSE, file_size_limit = EXCLUDED.file_size_limit, allowed_mime_types = EXCLUDED.allowed_mime_types;
