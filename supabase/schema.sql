-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
create table if not exists public.items (
  id text primary key,
  kind text not null check (kind in ('task','idea','note','file')),
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists items_created_at on public.items (created_at);

-- Lock the table: only the server (service role key) can read or write it.
alter table public.items enable row level security;
grant usage on schema public to service_role;
grant select, insert, update, delete on table public.items to service_role;

-- Private bucket for files you pass between phone and computer (50 MB per file on the free plan).
insert into storage.buckets (id, name, public)
values ('files', 'files', false)
on conflict (id) do nothing;
