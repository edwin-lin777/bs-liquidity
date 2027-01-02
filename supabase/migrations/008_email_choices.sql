-- One place to see what every user chose for their emails: one row per user,
-- with their markets and their settings side by side.
--
-- This is a view, not a table. It stores nothing. Each time it is opened it
-- reads users, email_markets, email_settings and emails, so it is never out
-- of date and there is nothing to keep in step. Open it in Supabase under
-- Table Editor, in the same list as the tables.
--
-- Safe to run more than once.

create or replace view email_choices
-- "security_invoker" makes the view obey the rules of whoever is looking.
-- Without it a view runs with its maker's rights and would show every
-- user's email address to anyone who could reach it.
with (security_invoker = true)
as
select
  u.email,
  u.joined,
  -- What job/emails.py will do for this user. It mirrors email_kind() there:
  -- no markets means no email, then "daily" wins over "new levels".
  case
    when m.markets is null      then 'never set up'
    when coalesce(s.daily, true) then 'on: every day'
    when s.new_levels            then 'on: new levels only'
    else                              'off'
  end as status,
  coalesce(cardinality(m.markets), 0) as market_count,
  coalesce(m.markets, '{}'::text[])   as markets,
  -- A user who never saved choices gets the starting ones, as in 007.
  coalesce(s.timeframes, '{15m,1h,4h,1d,1w}'::text[]) as timeframes,
  coalesce(s.clean, 'decent')                         as clean,
  u.welcomed,
  e.last_sent,
  coalesce(e.sent_count, 0) as sent_count
from users u
left join (
  select user_id, array_agg(market order by market) as markets
  from email_markets
  group by user_id
) m on m.user_id = u.id
left join email_settings s on s.user_id = u.id
left join (
  select user_id, max(sent) as last_sent, count(*) filter (where status = 'sent') as sent_count
  from emails
  group by user_id
) e on e.user_id = u.id
order by u.joined;

-- Only you in the dashboard, and the script, may read it. The site may not.
revoke all on email_choices from anon, authenticated;
grant select on email_choices to service_role;
