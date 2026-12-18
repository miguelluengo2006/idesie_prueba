-- Setter con IA por WhatsApp: la conversación de cada lead y quién la lleva (la IA o una persona).
-- Solo añade una tabla y columnas: no cambia ni borra nada de lo que hay.

CREATE TABLE IF NOT EXISTS wa_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  lead_id uuid REFERENCES leads(id) ON DELETE CASCADE,
  direction text NOT NULL CHECK (direction IN ('in', 'out')),
  -- quién lo escribió: la persona (lead), la IA o alguien del equipo
  author text NOT NULL CHECK (author IN ('lead', 'ai', 'human', 'system')),
  body text NOT NULL,
  -- id del mensaje en WhatsApp (para no guardar dos veces el mismo y seguir su estado)
  wa_message_id text UNIQUE,
  status text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_wa_messages_lead ON wa_messages(lead_id, created_at);

-- 'ai': la IA contesta sola · 'human': alguien del equipo ha tomado la conversación · 'off': no se escribe
ALTER TABLE leads ADD COLUMN IF NOT EXISTS setter_mode text NOT NULL DEFAULT 'ai';
ALTER TABLE leads ADD COLUMN IF NOT EXISTS wa_last_inbound_at timestamptz;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS setter_followups integer NOT NULL DEFAULT 0;

-- Solo el servidor (service role) lee y escribe los mensajes
ALTER TABLE wa_messages ENABLE ROW LEVEL SECURITY;
