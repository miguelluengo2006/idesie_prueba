-- Documentos que se piden según la modalidad: a todos, solo al presencial o solo al online. Idempotente.
ALTER TABLE student_doc_requirements ADD COLUMN IF NOT EXISTS modality TEXT NOT NULL DEFAULT 'all' CHECK (modality IN ('all', 'presencial', 'online'));
