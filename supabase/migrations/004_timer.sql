-- Starts the Scan workflow on GitHub every 15 minutes. GitHub's own timer
-- only fired every few hours, so Supabase presses the button instead.
--
-- Before running this file:
--   1. Turn on the pg_cron and pg_net extensions (Database > Extensions).
--   2. Save a GitHub token in Vault under the name github_scan_token.
--      The token is never written in this file or anywhere in the repo.

select cron.schedule(
  'start-scan',
  '5,20,35,50 * * * *',  -- UTC, the same minutes as .github/workflows/scan.yml
  $$
  select net.http_post(
    url := 'https://api.github.com/repos/edwin-lin777/bs-liquidity/actions/workflows/scan.yml/dispatches',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (
        select decrypted_secret from vault.decrypted_secrets where name = 'github_scan_token'
      ),
      'Accept', 'application/vnd.github+json',
      'Content-Type', 'application/json',
      'User-Agent', 'bs-liquidity-timer'
    ),
    body := jsonb_build_object('ref', 'main'),
    timeout_milliseconds := 5000
  );
  $$
);

-- The timer's own run history is never cleaned up unless something trims it.
select cron.schedule(
  'trim-cron-history',
  '0 3 * * *',
  $$ delete from cron.job_run_details where end_time < now() - interval '7 days' $$
);

-- To stop the timer: select cron.unschedule('start-scan');
