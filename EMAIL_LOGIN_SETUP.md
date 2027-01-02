# Setting up real data, Google login and the daily email

## Where it stands (2026-12-31)

| Step | State |
|---|---|
| 1. The board's key | Done. The live board reads real levels |
| 2. The tables | Done: files 005, 006, 007 and 008 are run |
| 3. Google login | Done, and the Google app is published ("In production") |
| 4. Where the site lives | Done by Edwin in Supabase. Not checked from outside |
| 5. Resend key and a test email | Done |
| 6. Your own domain | Done. Resend shows `mail.bs-liquidity.com` as verified, and a test from it was accepted |
| 7. "Email me a link" for everyone | **Not done.** Needs the Resend key typed into Supabase. The option is hidden on the site until then. After it is done, set `EMAIL_LINK_WORKS` to true in `web/app/board/Emails.tsx` |
| 8. GitHub and Vercel | Done. The sender and site address are now written in `.github/workflows/emails.yml`, so the two GitHub variables are no longer read |

Still open with Google: it does not show the app name and logo on the sign-in popup until the branding is verified. Ownership of `www.bs-liquidity.com` was proven on 2026-12-31 with the file `web/public/google7733f94ba82d9336.html`, which must stay in the repo. Google asks to wait 24 hours, then press **Verify branding** again on the Branding page. If it still says the logo "does not uniquely identify your brand", pick "I believe the issues found are incorrect" to ask for a person to look.

The steps below are kept as a record of how each part was set up.

The code is built. These are the steps only Edwin can do, because they need his accounts. Do them in this order. Each one works on its own, so stopping after any step is fine.

| # | Step | Where | Time |
|---|---|---|---|
| 1 | Give the board its key | Supabase, then one file | 2 min |
| 2 | Make the users and email tables | Supabase | 2 min |
| 3 | Turn on Google login | Google Cloud, Supabase, then one file | 15 min |
| 4 | Tell Supabase where the site lives | Supabase | 2 min |
| 5 | Get a Resend key and send a test email | Resend, then one file | 10 min |
| 6 | Send from your own domain | Resend, your domain's DNS | 15 min plus waiting |
| 7 | Let "Email me a link" reach everyone | Supabase | 5 min |
| 8 | Give GitHub and Vercel the same values | GitHub, Vercel | 5 min |

## 1. Give the board its key

1. Supabase dashboard, your project, **Project Settings**, **API Keys**.
2. Copy the **Publishable key**. It starts with `sb_publishable_`. It is safe in a browser. Do not copy the secret key.
3. Open `web/.env.local` and paste it after `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=`. The URL line above it is already filled in.
4. Stop and start the dev server. The bottom left of the board changes from "Sample data" to "Updated ... ago".

## 2. Make the users and email tables

1. Supabase, **SQL Editor**, new query.
2. Paste all of `supabase/migrations/005_users_and_emails.sql` and press **Run**.

It makes three tables:

| Table | One row is |
|---|---|
| `users` | One person who signed in: their email, when they joined, their plan. It fills itself in |
| `email_markets` | One market one user picked for the daily email |
| `emails` | One daily email, waiting or sent |

After this, **Table Editor**, `users` shows everyone who has signed in.

Then do the same with `supabase/migrations/006_welcome.sql` and `supabase/migrations/007_email_settings.sql`. 007 adds the table for each user's email choices (daily or new levels, timeframes, how clean), and the time each level was first found. Run 007 before the matching script is pushed, because the script reads those columns.

Last, run `supabase/migrations/008_email_choices.sql` the same way. It adds no table. It adds a view called `email_choices` that shows, one row per user, which markets and settings they chose. Find it under Table Editor.

About 006: It adds one column to `users`, `welcomed`, which records when each user got the welcome email. Until it is run, the welcome is skipped and the run ends red, but the daily email still goes out.

## 3. Turn on Google login

The board uses Google's own button. It opens Google's popup on top of the board, so people never see a Supabase address.

In Supabase first, to get one address:

1. **Authentication**, **Sign In / Providers**, **Google**. Leave this page open.
2. Copy the **Callback URL** shown there. It ends in `/auth/v1/callback`.

Then in Google Cloud:

1. Go to `https://console.cloud.google.com/auth/clients/create`. Make a project if it asks.
2. If it asks for a consent screen first: app name "BS Liquidity", your email, audience **External**. The app name is what people see in the popup.
3. Application type: **Web application**.
4. **Authorized JavaScript origins**: add `http://localhost:3000` and `http://localhost`. Add the real site address once it is live. The button only works on addresses listed here.
5. **Authorized redirect URIs**: paste the Callback URL from Supabase.
6. Press **Create**. Copy the **Client ID** (it ends in `.apps.googleusercontent.com`) and the **Client Secret**.
7. Under **Data Access (Scopes)** make sure `openid`, `userinfo.email` and `userinfo.profile` are on. The last two are on by default.

Back in Supabase, on the Google page: switch it on, paste the Client ID and the Client Secret, press **Save**.

Last, the board needs the Client ID too:

1. Open `web/.env.local` and paste the Client ID after `NEXT_PUBLIC_GOOGLE_CLIENT_ID=`. It is safe in a browser. The Client Secret goes nowhere in the repo.
2. Stop and start the dev server.

If that line is left empty, the board falls back to the older way, which sends people to a Google page that shows the Supabase address.

## 4. Tell Supabase where the site lives

Supabase, **Authentication**, **URL Configuration**.

| Field | Value now | Value once the site is live |
|---|---|---|
| Site URL | `http://localhost:3000` | your site's address |
| Redirect URLs | add `http://localhost:3000/**` | also add `https://your-site/**` |

This matters for the link in "Email me a link", which must lead back to the board. Google's button does not use it.

## 5. Get a Resend key and send a test email

1. Sign up at `resend.com` with the BS Liquidity email.
2. **API Keys**, **Create API Key**. Copy it. It starts with `re_`.
3. Open `.env` at the top of the repo and paste it after `RESEND_API_KEY=`.
4. On the board, sign in with Google using the same address as your Resend account, then open the cog at the top right, press **Email settings**, and pick a few markets.
5. Run this from the repo folder:

```powershell
py -3.12 job/emails.py
```

It prints something like `2026-12-31: 1 users with picks, 1 sent, 0 failed`. Until step 6 is done, Resend only delivers to your own Resend address.

## 6. Send from your own domain

The domain is `bs-liquidity.com` and its DNS is at Cloudflare.

In Resend:

1. **Domains**, **Add Domain**.
2. Name: `mail.bs-liquidity.com`. Resend suggests a part of the domain like this, so a spam complaint about an email never hurts the main site. Pick the region nearest your users.
3. Resend shows a short list of DNS records. Leave that page open.

If Resend offers to set the records up in Cloudflare for you, that works too and skips the next part.

In Cloudflare, at `dash.cloudflare.com`: pick `bs-liquidity.com`, then **DNS**, **Records**. For each record Resend lists, press **Add record** and copy it across:

| Resend shows | Cloudflare field |
|---|---|
| Type (MX or TXT) | **Type** |
| Name, for example `send.mail` | **Name**. Paste it as Resend shows it. Cloudflare adds `.bs-liquidity.com` itself |
| Value or Content | **Mail server** for MX, **Content** for TXT |
| Priority, MX only | **Priority** |
| TTL | Leave on **Auto** |

Expect about three: one MX and two TXT. The long TXT one is a signature key. Copy it with the copy button, never by hand.

Back in Resend, press **Verify**. It usually takes a few minutes and can take a few hours.

Then in `.env`, change `EMAIL_FROM` to `BS Liquidity <levels@mail.bs-liquidity.com>`.

## 7. Let "Email me a link" reach everyone

Until this is done, Supabase's own sender only emails members of your Supabase team, and only a couple an hour. Google login is not affected.

Supabase, **Authentication**, **Email** (under Notifications), **SMTP Settings**:

| Field | Value |
|---|---|
| Sender email | an address on your verified domain |
| Sender name | BS Liquidity |
| Host | `smtp.resend.com` |
| Port | `465` |
| Username | `resend` |
| Password | your Resend API key |

While you are there, swap Supabase's plain emails for ours. Same **Email** page, **Templates** tab:

| Template | Subject | Body: paste all of |
|---|---|---|
| **Magic Link** | `Your sign-in link for BS Liquidity` | `supabase/email_templates/magic_link.html` |
| **Confirm signup** | `Confirm your email for BS Liquidity` | `supabase/email_templates/confirm_signup.html` |

Leave `{{ .ConfirmationURL }}` in the body exactly as it is. Supabase swaps it for the real link in each email. All four emails are shown side by side in `web/design/email-templates.html`.

## 8. Give GitHub and Vercel the same values

GitHub, the repo, **Settings**, **Secrets and variables**, **Actions**:

| Kind | Name | Value |
|---|---|---|
| Secret | `RESEND_API_KEY` | the Resend key |
| Variable | `EMAIL_FROM` | the same as in `.env` |
| Variable | `SITE_URL` | `https://www.bs-liquidity.com`, no slash at the end |

The daily email runs from `.github/workflows/emails.yml` at 06:00 UTC. Until the three values above are set, that run fails with "Not set: ...". That is on purpose, so a missing key is never silent.

Vercel, the project, **Settings**, **Environment Variables**:

| Name | Value |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | the same as in `web/.env.local` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | the same as in `web/.env.local` |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | the same as in `web/.env.local` |

If the two Supabase values are missing on Vercel, the live site shows made-up levels and says "Sample data".

Checked 2026-12-31: the site is live on Vercel at `https://www.bs-liquidity.com`. The address without `www` forwards to it.

Sign-in on the live site needs that exact address, with the `www`, in two more places:

| Where | Field | Value |
|---|---|---|
| Google Cloud, **Clients**, your client | **Authorized JavaScript origins** | `https://www.bs-liquidity.com` |
| Supabase, **Authentication**, **URL Configuration** | **Site URL** | `https://www.bs-liquidity.com` |
| Same page | **Redirect URLs** | add `https://www.bs-liquidity.com/**` |

Google matches the address letter for letter, so `https://bs-liquidity.com` without the `www` does not cover it.
