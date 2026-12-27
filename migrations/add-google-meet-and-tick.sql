-- Cuenta de Google conectada para crear las llamadas con enlace de Google Meet
create table if not exists public.google_calendar_connections (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  google_email text not null,
  refresh_token_enc text not null,
  calendar_id text not null default 'primary',
  connected_by uuid references auth.users(id) on delete set null,
  connected_at timestamptz not null default now(),
  last_error text,
  last_error_at timestamptz
);
alter table public.google_calendar_connections enable row level security;
revoke all on public.google_calendar_connections from anon, authenticated;

-- Tarea cada hora (recordatorios de llamada y seguimientos de Tomás): la base de datos llama a la web con un
-- token aleatorio que solo vive aquí (Vault); la web compara su huella.
create table if not exists public.cron_tokens (
  name text primary key,
  token_hash text not null,
  created_at timestamptz not null default now()
);
alter table public.cron_tokens enable row level security;
revoke all on public.cron_tokens from anon, authenticated;
