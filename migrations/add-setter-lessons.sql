-- Lo que Tomás aprende de sus conversaciones: propuestas de la IA o del equipo. Solo usa las aprobadas.
CREATE TABLE IF NOT EXISTS setter_lessons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  body text NOT NULL,
  why text,
  source text NOT NULL DEFAULT 'ai' CHECK (source IN ('ai', 'team')),
  status text NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed', 'approved', 'rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_setter_lessons_owner ON setter_lessons(owner_id, status, created_at DESC);
CREATE TABLE IF NOT EXISTS setter_learning_runs (
  owner_id uuid PRIMARY KEY,
  last_run_at timestamptz NOT NULL
);
ALTER TABLE setter_lessons ENABLE ROW LEVEL SECURITY;
ALTER TABLE setter_learning_runs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON setter_lessons, setter_learning_runs FROM anon, authenticated;
