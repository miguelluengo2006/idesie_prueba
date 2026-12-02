-- Acciones rápidas del CRM: cuándo toca volver a contactar a cada lead, cuándo se le contactó por última vez
-- y cuántos intentos van. Solo añade columnas (no cambia ni borra nada).
ALTER TABLE leads ADD COLUMN IF NOT EXISTS next_action_at timestamptz;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS last_contact_at timestamptz;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS contact_attempts integer NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS idx_leads_next_action ON leads(owner_id, next_action_at);

-- Lo que está abierto y nunca se ha tocado entra en la cola de hoy
UPDATE leads SET next_action_at = now()
WHERE next_action_at IS NULL AND status IN ('new', 'contacted', 'admission', 'followup');
