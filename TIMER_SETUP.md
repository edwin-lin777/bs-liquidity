# BS Liquidity: switching on the 15-minute timer

GitHub's own timer runs the scan every 4 to 9 hours, not every 15 minutes. This sets up Supabase to start the run instead. It takes about 10 minutes and only Edwin can do it, because it needs a GitHub token.

The token is a secret. Never put it in this repo, in a chat, or in a screenshot.

## 1. Create the GitHub token

1. Open https://github.com/settings/personal-access-tokens/new while signed in to GitHub.
2. Token name: `bs-liquidity timer`.
3. Expiration: the longest option. Write the date down in section 5 below.
4. Repository access: "Only select repositories", then pick `bs-liquidity`.
5. Permissions, Repository permissions: set "Actions" to "Read and write". Leave the rest.
6. Click "Generate token" and copy it. It starts with `github_pat_`. GitHub shows it once.

## 2. Turn on two extensions in Supabase

1. In the Supabase project, open Database, then Extensions.
2. Search `pg_cron` and switch it on.
3. Search `pg_net` and switch it on.

## 3. Save the token in Supabase Vault

In the SQL Editor, run this one line with the token pasted between the first pair of quotes:

```sql
select vault.create_secret('PASTE_THE_TOKEN_HERE', 'github_scan_token', 'Starts the Scan workflow in bs-liquidity');
```

Do not save this query as a snippet. Close the tab after it says "Success".

## 4. Start the timer

In the SQL Editor, paste everything from `supabase/migrations/004_timer.sql` and click Run.

## 5. Check it

| Where | What to look for |
|---|---|
| GitHub, Actions tab, "Scan" | A new run every 15 minutes, at minutes 5, 20, 35 and 50. They show as started manually |
| Supabase, Table Editor, `runs` | A new row every 15 minutes |

If nothing arrives after 20 minutes, run this in the SQL Editor to see what GitHub answered. A `status_code` of 204 or 200 is good, and 401 means the token is wrong.

```sql
select status_code, content, created from net._http_response order by created desc limit 5;
```

Token expires on: (fill in)

## To stop the timer

```sql
select cron.unschedule('start-scan');
```

## To replace the token later

Create a new token as in step 1, then run this with the new token pasted in:

```sql
select vault.update_secret(
  (select id from vault.secrets where name = 'github_scan_token'),
  'PASTE_THE_NEW_TOKEN_HERE'
);
```
