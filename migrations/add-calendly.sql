-- Calendly: las llamadas se reservan en Calendly y el CRM las copia (cada 5 minutos y al momento desde la web).
-- calendly_state: la cuenta conectada (se detecta sola con CALENDLY_TOKEN) y cómo fue la última sincronización.
-- calendly_events: cada reserva de Calendly y el lead al que se ha asociado, para no repetir avisos.

create table if not exists public.calendly_state (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  user_uri text,
  user_name text,
  event_type_uri text,
  event_name text,
  scheduling_url text,
  last_sync_at timestamptz,
  last_error text,
  updated_at timestamptz not null default now()
);

create table if not exists public.calendly_events (
  event_uri text primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  invitee_uri text,
  lead_id uuid references public.leads(id) on delete set null,
  start_time timestamptz,
  status text not null,
  seen_updated_at text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_calendly_events_lead on public.calendly_events(lead_id);

alter table public.calendly_state enable row level security;
alter table public.calendly_events enable row level security;
revoke all on public.calendly_state from anon, authenticated;
revoke all on public.calendly_events from anon, authenticated;
