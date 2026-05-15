-- ============================================================
-- ERP Project Management Tool — Supabase Schema
-- Run this in the Supabase SQL Editor to set up your database.
-- ============================================================

-- Enable pgcrypto for gen_random_uuid()
create extension if not exists "pgcrypto";

-- -------------------------------------------------------
-- users
-- -------------------------------------------------------
create table if not exists public.users (
  id            uuid primary key default gen_random_uuid(),
  name          text,
  email         text not null unique,
  password      text not null,          -- bcrypt hash
  role          text not null default 'staff' check (role in ('admin', 'staff')),
  avatar        text,
  is_active     boolean not null default true,
  last_login    timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- -------------------------------------------------------
-- refresh_tokens  (replaces the embedded array in Mongoose)
-- -------------------------------------------------------
create table if not exists public.refresh_tokens (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.users(id) on delete cascade,
  token      text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '7 days')
);

-- Index for fast token lookups
create index if not exists idx_refresh_tokens_token   on public.refresh_tokens(token);
create index if not exists idx_refresh_tokens_user_id on public.refresh_tokens(user_id);

-- -------------------------------------------------------
-- projects
-- -------------------------------------------------------
create table if not exists public.projects (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  description text,
  status      text not null default 'planning'
                check (status in ('planning', 'in-progress', 'completed', 'on-hold')),
  priority    text not null default 'medium'
                check (priority in ('low', 'medium', 'high', 'urgent')),
  start_date  date,
  end_date    date,
  progress    integer not null default 0 check (progress between 0 and 100),
  budget      numeric(12, 2),
  tags        text[],
  created_by  uuid references public.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- -------------------------------------------------------
-- project_members  (many-to-many: projects <-> users)
-- -------------------------------------------------------
create table if not exists public.project_members (
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id    uuid not null references public.users(id)    on delete cascade,
  primary key (project_id, user_id)
);

-- -------------------------------------------------------
-- Auto-update updated_at via trigger
-- -------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace trigger trg_users_updated_at
  before update on public.users
  for each row execute function public.set_updated_at();

create or replace trigger trg_projects_updated_at
  before update on public.projects
  for each row execute function public.set_updated_at();

-- -------------------------------------------------------
-- activity_logs
-- -------------------------------------------------------
create table if not exists public.activity_logs (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid references public.users(id) on delete set null,
  user_email  text,                          -- snapshot in case user is deleted
  user_role   text,
  action      text not null,                 -- e.g. 'LOGIN', 'LOGOUT', 'REGISTER'
  entity      text,                          -- e.g. 'auth', 'project'
  entity_id   text,                          -- id of the affected record (optional)
  status      text not null default 'success' check (status in ('success', 'failure')),
  ip_address  text,
  user_agent  text,
  metadata    jsonb,                         -- any extra context
  created_at  timestamptz not null default now()
);

create index if not exists idx_activity_logs_user_id   on public.activity_logs(user_id);
create index if not exists idx_activity_logs_action    on public.activity_logs(action);
create index if not exists idx_activity_logs_created_at on public.activity_logs(created_at desc);

alter table public.activity_logs disable row level security;

-- -------------------------------------------------------
-- Row Level Security (disabled — backend uses service role)
-- Enable and add policies here if you ever expose Supabase
-- directly to the frontend.
-- -------------------------------------------------------
alter table public.users          disable row level security;
alter table public.refresh_tokens disable row level security;
alter table public.projects       disable row level security;
alter table public.project_members disable row level security;
