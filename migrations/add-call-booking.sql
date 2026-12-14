-- Reserva de llamadas propia (sustituye a Calendly).
-- booking_settings: horario semanal (hora de Madrid) y días cerrados que el equipo edita desde CRM → Llamadas.
CREATE TABLE IF NOT EXISTS booking_settings (
  owner_id UUID PRIMARY KEY,
  weekly JSONB NOT NULL DEFAULT '{}'::jsonb,
  blocked_dates TEXT[] NOT NULL DEFAULT '{}',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE booking_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON booking_settings FROM anon, authenticated;

-- Una sola llamada por franja: dos personas no pueden reservar la misma hora aunque lo hagan a la vez.
-- Una llamada cancelada (call_at a null) o un lead descartado (lost) liberan la franja.
CREATE UNIQUE INDEX IF NOT EXISTS leads_one_call_per_slot
  ON leads (owner_id, call_at)
  WHERE call_at IS NOT NULL AND status <> 'lost';
