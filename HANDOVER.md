# Handover

Written 2026-12-31, for whoever picks this up next: Edwin on another computer, or a new Claude session. Read `CLAUDE.md` first for how to work with Edwin, then this.

It describes the repo as of the commit that adds this file.

Two things in the older notes will mislead you:

- `CLAUDE.md` says the notes live in a `notes` folder. They do not. `BOARD.md`, `DESIGN.md` and `HISTORY.md` sit at the top of the repo.
- `PLAN.md` section 3 says reading from Supabase, logins and email are "not built". They are built and live. For the frontend and the emails, trust this file and `BOARD.md`.

## Prompt to paste into a new Claude session

Open the repo folder in the editor, open Claude, and paste this as the first message.

```text
I am picking up BS Liquidity on a different computer. It was built with Claude Code on my desktop PC.

First, read these in order and do not change anything yet:
1. CLAUDE.md, for how to work with me.
2. HANDOVER.md, for what is live, what is easy to break and what is left.
3. BOARD.md, DESIGN.md or PLAN.md only when the task touches them. Where PLAN.md and HANDOVER.md disagree, HANDOVER.md is right.

Then check this computer and tell me what is missing. Fix nothing that involves accounts or keys.
- Run git pull. Tell me if main matches origin/main and if anything is uncommitted.
- Show me git config user.name and user.email. Commits must show me as the only author. Do not change them yourself.
- Check that .env at the top of the repo and web/.env.local exist. They are not on GitHub. If one is missing, tell me and I will copy it from my PC. Never print, paste or commit what is in them.
- Check Python 3.12 and Node are installed. In job, install requirements.txt and pytest, then run the tests. 176 should pass. In web, run npm install, then npx tsc --noEmit and npm run lint.

Rules, some of which are not in CLAUDE.md:
- No "Co-Authored-By: Claude" or "Generated with Claude Code" lines in commits or pull requests. Never pass --author.
- Commit and push only when I ask.
- You do not need to stop after every function. Build the agreed steps through, then double check and show me the output.
- Plain words, no em dashes, tables for comparisons.
- npm commands run inside web, never at the top of the repo.
- Do not create accounts or change settings on GitHub, Vercel, Supabase, Resend or Google Cloud. Tell me what to click.
- The secret key and the Resend key never go in web. The site uses only the Supabase address and the publishable key.
- Do not redesign the board or the landing page.

When you are done, give me one short table: what is set up, what is missing, and what HANDOVER.md says is left. Then wait for me to say what to work on.
```

## 1. What is live

The site is at `https://www.bs-liquidity.com`. The address without `www` forwards to it. Google sign-in matches the address letter for letter, so the `www` matters.

| Part | State |
|---|---|
| Board (`/board`) | Live, on real levels from Supabase. Needs a sign-in: a signed-out visitor sees it blurred behind a sign-in box that cannot be closed, and after signing in with Google is asked once about emails, with a Skip, then gets the board. A soft wall, so the levels are still readable from the database |
| Landing page (`/`) | Live |
| Privacy and terms (`/privacy`, `/terms`) | Live |
| Google sign-in | Live, and open to anyone with a Google account |
| "Email me a link" sign-in | Built but hidden, since it only works for Edwin until step 7 of `EMAIL_LOGIN_SETUP.md` is done. Then set `EMAIL_LINK_WORKS` to true in `web/app/board/Emails.tsx` |
| Emails | Live, sent from `levels@mail.bs-liquidity.com` through Resend |
| Scan | Runs on GitHub. Its timer is meant to fire every 15 minutes and in practice fires every 6 to 8 hours |

## 2. Where things are

| Path | What it is |
|---|---|
| `job/scan.py` | Finds the levels and saves them. Owned by the backend work |
| `job/emails.py` | Sends the emails. All its settings are at the top |
| `job/tests/` | 176 tests: `test_levels.py`, `test_scan.py`, `test_emails.py` |
| `supabase/migrations/` | Files 001 to 008. All eight have been run in the live database. 008 is the `email_choices` view, run 2027-01-02 |
| `supabase/email_templates/` | Two sign-in emails to paste into Supabase. Not pasted yet |
| `.github/workflows/scan.yml` | The scan's timer |
| `.github/workflows/emails.yml` | Runs the emails after every scan, and at 06:00 UTC |
| `web/app/board/` | The board, its dialog (`Emails.tsx`), Google's button (`GoogleButton.tsx`) |
| `web/app/page.tsx` | The landing page |
| `web/lib/supabase.ts`, `web/lib/account.ts` | Reading the tables, and signing in |
| `web/design/` | Mockups and preview pages. Reference only, not served |
| `EMAIL_LOGIN_SETUP.md` | Each setup step and whether it is done |
| `TIMER_SETUP.md` | The 15-minute timer. Not done |

## 3. Setting up on another computer

1. `git pull`.
2. Make the two key files below. Git ignores both, so they are never in the repo. Copy them from the first computer by hand, or build them again from the dashboards. Never put them in a commit, an email or a chat.
3. Inside `web`: `npm install`.
4. Python 3.12, then `pip install -r job/requirements.txt` and `pip install pytest`.
5. Check `git config user.email` is the personal email on Edwin's GitHub account. An earlier commit from the laptop used a different one. Vercel's free plan only deploys commits by the account owner.

| File | Names it must hold |
|---|---|
| `.env`, at the top of the repo | `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `RESEND_API_KEY`, `EMAIL_FROM`, `SITE_URL` |
| `web/.env.local` | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_GOOGLE_CLIENT_ID` |

The secret key and the Resend key never go in `web/`. Without `web/.env.local` the board still runs, on made-up levels, and says "Sample data".

| To do this | Run this |
|---|---|
| Start the site | `npm run dev`, inside `web`. Then open `http://localhost:3000` |
| Check the site's code | `npx tsc --noEmit`, `npm run lint`, `npm run build`, all inside `web` |
| Run the tests | `py -3.12 -m pytest -q`, inside `job` |
| Run the emails once | `py -3.12 job/emails.py`, from the top of the repo. This sends real email |

## 4. How the emails work

- Emails are optional. Someone who has just signed in through the wall and has no markets saved is shown the email page once, headed "Want the cleanest levels by email?", with Skip and "Start emails". A member whose browser remembers them is not asked again. Any time later, a signed-in user opens the cog at the top right of the board, then "Email settings", and picks markets in that dialog. Then one choice of when (every day, or only on days a new level appears), which timeframes, and how clean.
- Nobody gets more than one levels email a day. The `emails` table allows one row per user per day, so the database enforces it.
- A new user also gets one welcome email, once.
- What counts as "new" is judged on the database's clock, not the computer's.
- The scan sometimes saves an old level again as a new row. `NEWS_TOUCH_AGE` in `job/emails.py` guards against calling those new. It does not catch all of them on 15m. The real fix would be in how `job/scan.py` identifies a level, which is not decided.

## 5. Things that are easy to break

| Rule | Why |
|---|---|
| Commits are by Edwin, with no Claude co-author line. Commit and push only when he asks | His rule |
| `CLEAN_SCORE` is in `job/emails.py` and in `web/lib/account.ts`. Both must hold the same numbers (60, 50, 0) | One decides the email, the other is what the dialog shows |
| `TOLERANCE_SHARE` in `web/app/board/helpers.ts` must equal `TOLERANCE_MULTIPLIER` in `job/scan.py` (0.2) | The board's closeness filter works the typical candle back out of the ± |
| `web/public/google7733f94ba82d9336.html` must stay | It is Google's proof that Edwin owns the site |
| `SITE_URL` and `EMAIL_FROM` for the live emails are written in `emails.yml`, not in GitHub's variables | They are not secrets, and this way they can be read and changed in the repo |
| The board is cached for one minute (`web/app/board/page.tsx`) | A change in the database can take a minute to show |

Colours: the board and the emails show equal highs in blue and equal lows in red. The landing page matches since 2026-12-31. Its hero also shows a picture of an inbox with the new-levels emails on the right, and an ASCII fishing boat on the waterline.

On the desktop PC only: Windows still treats Vancouver as 8 hours behind UTC in winter, but B.C. has been 7 hours behind all year since March 2026. So the clock shows the right time and that PC's idea of UTC is an hour ahead. Timestamps printed by scripts run there are an hour off. The live runs on GitHub are not affected.

## 6. What is left

Only Edwin can do these, because they need his accounts:

| Item | What it unlocks |
|---|---|
| `EMAIL_LOGIN_SETUP.md` step 7: Resend as Supabase's mail sender, and paste the two templates | "Email me a link" for everyone |
| `TIMER_SETUP.md` | Levels that are minutes old, not hours |
| Google's branding check: press **Verify branding** again on the Branding page, 24 hours after 2026-12-31 | The sign-in popup shows "BS Liquidity" and the logo. Two issues were found on the first try: ownership (fixed since) and the logo (still open) |

Edwin's decisions, still open:

| Item | Note |
|---|---|
| Is 60 the right line for Super clean | Set from his verdicts on nine example charts, `web/design/clean-examples.html`. His answers allow 58 to 64 |
| The reason line in the board's side panel | Its cut-offs (70 and 40) were set for an older score |
| A steadier identity for a level in the scan | See section 4 |
| The closeness filter in the emails too | It is on the board only |

Work worth doing before advertising:

| Item | Why |
|---|---|
| Phone layout | The board has a minimum width of 1120 pixels and scrolls sideways on a phone |
| One-click unsubscribe | Stopping emails needs a sign-in today. People who cannot find the exit press "spam" |
| Fold the welcome into the first levels email | A new user gets two emails at the same moment |

Proven on 2026-12-31: Edwin signed in through the wall on the live site with a second Google account that had never used the site. The box closed and the board cleared, and Supabase shows two accounts. Through the button, a first visit takes three clicks (Continue with Google, pick the account, Allow) and later visits take two, because Google shows its Allow screen only once per account.

To cut that down, the wall also asks Google for its one-click prompt ("Continue as ..."), which the browser shows to anyone already signed in to Google. It is set up in `web/app/board/GoogleButton.tsx`. The button stays as the way in for everyone else. Edwin saw the prompt appear and signed in through it on the live site on 2026-12-31. It shows only in a browser that is already signed in to Google, so not in a private window.

Not proven yet:

- The email page after a real Google sign-in (added 2027-01-02). It was tested with a stand-in session: the page opens after sign-in, Skip closes it, and a reload does not bring it back. Nobody has yet come through it with a real account and pressed "Start emails".
- Saving an email choice from the dialog while signed in.
- The settings cog, its menu and the emails on and off switch (added 2026-12-31). They pass the type check and were checked as a still picture, but nobody has used them signed in yet.
- Edwin's Supabase "Site URL" and "Redirect URLs" settings. He set them. They cannot be read from outside.

## 7. Seeing what users chose

`email_choices` is a view in Supabase (file 008). It has one row per user: their email, when they joined, a status (`never set up`, `on: every day`, `on: new levels only` or `off`), their markets, timeframes, how clean, and how many emails they were sent. Open it under Table Editor. It stores nothing, so it is always up to date. Only the dashboard and the script can read it. The site cannot.
