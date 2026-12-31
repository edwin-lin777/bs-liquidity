-- Users and the daily email. Three tables: who has signed in, which markets
-- each of them picked, and one row for every email waiting or sent.
--
-- Safe to run more than once. Every step first checks whether it is already
-- done ("if not exists", "or replace", "drop ... if exists"), so a run that
-- stopped halfway can simply be run again.

-- One row per person who has signed in. Supabase keeps its own list in
-- auth.users, which the site cannot read. This is our copy of the parts we use.
create table if not exists users (
  id     uuid primary key references auth.users (id) on delete cascade,
  email  text,
  joined timestamptz not null default now(),
  plan   text not null default 'free'  -- everyone is free for now
);

-- Copies each new sign-up into users, and a changed address too.
-- "security definer" lets it write to users, which the person signing in
-- has no right to do. The database runs it by itself, never the site.
create or replace function copy_user() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.users (id, email) values (new.id, new.email)
  on conflict (id) do update set email = excluded.email;
  return new;
end;
$$;

create or replace trigger copy_user
  after insert or update of email on auth.users
  for each row execute function copy_user();

-- Anyone who signed in before this file was run.
insert into users (id, email) select id, email from auth.users
on conflict (id) do nothing;

-- One row per market a user wants in their daily email. No rows = no email.
create table if not exists email_markets (
  user_id uuid not null default auth.uid()  -- filled in with whoever is signed in
          references users (id) on delete cascade,
  market  text not null references markets (symbol),
  primary key (user_id, market)
);

-- The queue. The script adds a row first, then sends it, then marks it sent.
-- If a send fails the row stays waiting and the next run tries it again.
create table if not exists emails (
  id      bigint generated always as identity primary key,
  user_id uuid not null references users (id) on delete cascade,
  day     date not null,  -- the UTC day this email is for
  status  text not null default 'waiting'
          check (status in ('waiting', 'sent', 'failed')),
  tries   smallint not null default 0,
  sent    timestamptz,
  error   text,           -- why the last try failed
  unique (user_id, day)   -- one email per user per day, however often the script runs
);

alter table users         enable row level security;
alter table email_markets enable row level security;
alter table emails        enable row level security;

-- A signed-in user can see their own row and their own picks, and nobody else's.
-- A policy cannot be replaced in place, so each is removed first if it is there.
drop policy if exists "own row: read"     on users;
drop policy if exists "own picks: read"   on email_markets;
drop policy if exists "own picks: add"    on email_markets;
drop policy if exists "own picks: remove" on email_markets;
create policy "own row: read"     on users         for select to authenticated using (id = auth.uid());
create policy "own picks: read"   on email_markets for select to authenticated using (user_id = auth.uid());
create policy "own picks: add"    on email_markets for insert to authenticated with check (user_id = auth.uid());
create policy "own picks: remove" on email_markets for delete to authenticated using (user_id = auth.uid());

-- The emails table has no policy, so only the script can touch it.
revoke all on users, email_markets, emails from anon, authenticated;
grant select on users to authenticated;
grant select, insert, delete on email_markets to authenticated;
grant select, insert, update, delete on users, email_markets, emails to service_role;
grant usage, select on sequence emails_id_seq to service_role;
