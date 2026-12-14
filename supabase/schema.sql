-- Spark – Schema
-- Im Supabase SQL Editor ausführen.

create extension if not exists "pgcrypto";

create table if not exists public.ideas (
  id          uuid primary key default gen_random_uuid(),
  content     text not null,
  tags        text[] not null default '{}',
  is_pinned   boolean not null default false,
  is_archived boolean not null default false,
  subnotes    jsonb not null default '[]'::jsonb,
  status      text default null,
  due_date    date default null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Migration für bestehende Installationen (idempotent)
alter table public.ideas add column if not exists subnotes jsonb not null default '[]'::jsonb;
alter table public.ideas add column if not exists status   text default null;
alter table public.ideas add column if not exists due_date date default null;

alter table public.ideas drop constraint if exists ideas_status_check;
alter table public.ideas add constraint ideas_status_check
  check (status is null or status in ('red', 'orange', 'blue', 'green', 'purple'));

alter table public.ideas drop constraint if exists ideas_subnotes_is_array;
alter table public.ideas add constraint ideas_subnotes_is_array
  check (jsonb_typeof(subnotes) = 'array');

create index if not exists ideas_due_date_idx on public.ideas (due_date) where due_date is not null;
create index if not exists ideas_created_at_idx on public.ideas (created_at desc);
create index if not exists ideas_tags_idx on public.ideas using gin (tags);

-- updated_at automatisch pflegen
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists ideas_set_updated_at on public.ideas;
create trigger ideas_set_updated_at
  before update on public.ideas
  for each row execute function public.set_updated_at();

-- Row Level Security: aktiviert, KEINE Policies.
-- => anon/authenticated haben keinerlei Zugriff.
--    Nur der Server (service_role) umgeht RLS.
alter table public.ideas enable row level security;
alter table public.ideas force row level security;

revoke all on table public.ideas from anon, authenticated;

-- ============================================================
-- Aufgaben (gemeinsam für Owner & Partnerin)
-- ============================================================

grant usage on schema public to service_role;

create table if not exists public.tasks (
  id                 uuid primary key default gen_random_uuid(),
  title              text not null,
  priority           text not null default 'normal' check (priority in ('low', 'normal', 'high')),
  created_by         text not null check (created_by in ('owner', 'partner')),
  assigned_to        text not null check (assigned_to in ('owner', 'partner', 'both')),
  subnotes           jsonb not null default '[]'::jsonb,
  due_date           date default null,
  is_done            boolean not null default false,
  done_at            timestamptz default null,
  recurrence         jsonb default null,
  estimated_minutes  integer default null,
  recurrence_spawned boolean not null default false,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

-- Migration für bestehende Installationen (idempotent)
alter table public.tasks add column if not exists recurrence         jsonb   default null;
alter table public.tasks add column if not exists estimated_minutes  integer default null;
alter table public.tasks add column if not exists recurrence_spawned boolean not null default false;

alter table public.tasks drop constraint if exists tasks_subnotes_is_array;
alter table public.tasks add constraint tasks_subnotes_is_array
  check (jsonb_typeof(subnotes) = 'array');

alter table public.tasks drop constraint if exists tasks_recurrence_is_object;
alter table public.tasks add constraint tasks_recurrence_is_object
  check (recurrence is null or jsonb_typeof(recurrence) = 'object');

alter table public.tasks drop constraint if exists tasks_estimated_minutes_range;
alter table public.tasks add constraint tasks_estimated_minutes_range
  check (estimated_minutes is null or estimated_minutes between 1 and 1440);

create index if not exists tasks_open_idx on public.tasks (is_done, assigned_to);
create index if not exists tasks_created_at_idx on public.tasks (created_at desc);

drop trigger if exists tasks_set_updated_at on public.tasks;
create trigger tasks_set_updated_at
  before update on public.tasks
  for each row execute function public.set_updated_at();

-- RLS wie bei ideas: aktiv, keine Policies → nur service_role (Server) hat Zugriff.
alter table public.tasks enable row level security;
alter table public.tasks force row level security;

revoke all on table public.tasks from anon, authenticated;
grant all on table public.tasks to service_role;

-- Erinnerungs-Status für Push (idempotent)
alter table public.tasks add column if not exists reminder_3h_sent_at timestamptz default null;
alter table public.tasks add column if not exists due_notified_date   date        default null;

create index if not exists tasks_reminder_idx on public.tasks (created_at)
  where is_done = false and reminder_3h_sent_at is null;

-- ============================================================
-- Web-Push-Subscriptions (ein Eintrag pro Gerät/Browser)
-- ============================================================

create table if not exists public.push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  role       text not null check (role in ('owner', 'partner')),
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  user_agent text,
  created_at timestamptz not null default now()
);

create index if not exists push_subscriptions_role_idx on public.push_subscriptions (role);

alter table public.push_subscriptions enable row level security;
alter table public.push_subscriptions force row level security;

revoke all on table public.push_subscriptions from anon, authenticated;
grant usage on schema public to service_role;
grant all on table public.push_subscriptions to service_role;

-- ============================================================
-- App-Einstellungen (Key-Value), z. B. selbst gewählte Spitznamen
--   'partner_calls_owner' – so nennt die Partnerin den Owner
--   'owner_calls_partner' – so nennt der Owner die Partnerin
-- ============================================================

create table if not exists public.app_settings (
  key        text primary key,
  value      text not null,
  updated_at timestamptz not null default now()
);

drop trigger if exists app_settings_set_updated_at on public.app_settings;
create trigger app_settings_set_updated_at
  before update on public.app_settings
  for each row execute function public.set_updated_at();

alter table public.app_settings enable row level security;
alter table public.app_settings force row level security;

revoke all on table public.app_settings from anon, authenticated;
grant usage on schema public to service_role;
grant all on table public.app_settings to service_role;
