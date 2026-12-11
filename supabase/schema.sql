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
