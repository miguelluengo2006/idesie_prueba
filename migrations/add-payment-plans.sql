-- Pago a plazos (Máster BIM Online): un plan por alumno y sus cuotas.
-- Idempotente. Solo el servidor accede, con la clave de servicio: RLS activado y sin políticas para anon/authenticated.

CREATE TABLE IF NOT EXISTS payment_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL,
  order_id UUID UNIQUE REFERENCES shop_orders (id) ON DELETE SET NULL,
  public_token TEXT NOT NULL UNIQUE DEFAULT replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  first_name TEXT NOT NULL CHECK (length(first_name) BETWEEN 1 AND 100),
  last_name TEXT NOT NULL DEFAULT '' CHECK (length(last_name) <= 120),
  email TEXT NOT NULL CHECK (email = lower(email) AND length(email) BETWEEN 5 AND 254),
  phone TEXT NOT NULL DEFAULT '' CHECK (length(phone) <= 40),
  program TEXT NOT NULL CHECK (length(program) BETWEEN 2 AND 160),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'cancelled')),
  access TEXT NOT NULL DEFAULT 'not_started' CHECK (access IN ('not_started', 'open', 'closed')),
  access_changed_at TIMESTAMPTZ,
  -- Historial de lo que ha hecho el equipo o el sistema, una línea por acción
  log TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS payment_plans_owner_idx ON payment_plans (owner_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS plan_installments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id UUID NOT NULL REFERENCES payment_plans (id) ON DELETE CASCADE,
  position INTEGER NOT NULL CHECK (position BETWEEN 1 AND 24),
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  due_date DATE NOT NULL,
  -- Nueva fecha de cierre si el equipo da más días (NULL = 10 días después del vencimiento)
  extended_to DATE,
  reference TEXT NOT NULL UNIQUE CHECK (reference ~ '^CUO-[A-Z0-9]{12}-[0-9]{1,2}$'),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'claimed', 'paid', 'cancelled')),
  -- Último aviso enviado: 0 ninguno, 1 recordatorio, 2 día de pago, 3 retraso, 4 último aviso, 5 toca cerrar
  last_notice SMALLINT NOT NULL DEFAULT 0 CHECK (last_notice BETWEEN 0 AND 5),
  claimed_at TIMESTAMPTZ,
  provider_ref TEXT,
  provider_status TEXT,
  paid_at TIMESTAMPTZ,
  confirmed_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (plan_id, position)
);
CREATE INDEX IF NOT EXISTS plan_installments_due_idx ON plan_installments (due_date) WHERE status = 'pending';

ALTER TABLE payment_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE plan_installments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON payment_plans, plan_installments FROM anon, authenticated;
GRANT ALL ON payment_plans, plan_installments TO service_role;
