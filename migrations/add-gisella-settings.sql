-- Ajustes de Gisella (se cambian en el CRM) y recordatorios de documentos a los alumnos. Idempotente.
CREATE TABLE IF NOT EXISTS gisella_settings (
  owner_id UUID PRIMARY KEY,
  settings JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE gisella_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON gisella_settings FROM anon, authenticated;
GRANT ALL ON gisella_settings TO service_role;

ALTER TABLE student_applications ADD COLUMN IF NOT EXISTS doc_reminders SMALLINT NOT NULL DEFAULT 0;
ALTER TABLE student_applications ADD COLUMN IF NOT EXISTS doc_reminded_at TIMESTAMPTZ;
