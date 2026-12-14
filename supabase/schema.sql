-- TradeSabi backend schema (Supabase / Postgres).
-- Run this in the SQL editor of your project once, then set
-- NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.
--
-- One row per account holds the whole workspace document (the same Db shape the
-- app already uses), so every screen keeps working and data follows the user
-- across devices. Row level security makes a row readable only by its owner.

create table if not exists public.workspaces (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.workspaces enable row level security;

drop policy if exists "own workspace" on public.workspaces;
create policy "own workspace"
  on public.workspaces
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Table privileges. RLS decides which rows; these decide whether the role may
-- touch the table at all. anon can only ever see nothing (auth.uid() is null).
grant select on public.workspaces to anon;
grant select, insert, update, delete on public.workspaces to authenticated;
