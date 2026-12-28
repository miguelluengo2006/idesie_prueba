-- Documentos que se piden a cada persona. Idempotente.
-- doc_ids NULL = la lista general de su modalidad; con valor = exactamente esos, en ese orden (vacío = no se le pide ninguno).
ALTER TABLE student_applications ADD COLUMN IF NOT EXISTS doc_ids UUID[];
-- Con application_id, el documento es solo de esa persona y no sale en la lista general.
ALTER TABLE student_doc_requirements ADD COLUMN IF NOT EXISTS application_id UUID REFERENCES student_applications (id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS student_doc_requirements_app_idx ON student_doc_requirements (application_id) WHERE application_id IS NOT NULL;
