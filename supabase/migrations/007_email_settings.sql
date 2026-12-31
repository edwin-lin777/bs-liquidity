-- Email choices: when a user wants emails, on which timeframes, and how clean
-- a level must be. Also what the "new level" email needs to know what is new.
-- Safe to run more than once.

-- One row per user. A user with no row gets the starting choices below.
create table if not exists email_settings (
  user_id    uuid primary key default auth.uid()  -- filled in with whoever is signed in
             references users (id) on delete cascade,
  daily      boolean not null default true,   -- one email a day
  new_levels boolean not null default false,  -- an email when a new level appears
  timeframes text[]  not null default '{15m,1h,4h,1d,1w}',
  clean      text    not null default 'decent'
             check (clean in ('super', 'decent', 'kinda'))
);

-- When the scan first found each level. The scan never sends this column, so
-- the database fills it in once, on the first save, and later saves leave it.
alter table levels add column if not exists found timestamptz not null default now();

-- Levels found after this time are still new to this user. Only the script writes it.
alter table users add column if not exists new_levels_sent timestamptz;

alter table email_settings enable row level security;

-- A signed-in user can see, make and change their own choices, and nobody else's.
drop policy if exists "own choices: read"   on email_settings;
drop policy if exists "own choices: add"    on email_settings;
drop policy if exists "own choices: change" on email_settings;
create policy "own choices: read"   on email_settings for select to authenticated using (user_id = auth.uid());
create policy "own choices: add"    on email_settings for insert to authenticated with check (user_id = auth.uid());
create policy "own choices: change" on email_settings for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

revoke all on email_settings from anon, authenticated;
grant select, insert, update on email_settings to authenticated;
grant select, insert, update, delete on email_settings to service_role;
