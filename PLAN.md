# BS Liquidity: full plan

Exported 2026-12-28 from the planning chats. This is the handoff for building. Rules for how to work are in `CLAUDE.md`. Design, the board spec and the history of decisions are in the `notes` folder.

## 1. What it is

- A site that finds equal highs (EQH) and equal lows (EQL) across 25 markets and five timeframes (15m, 1H, 4H, 1D, 1W) and ranks them on one page, so a trader does not have to open every chart.
- BS stands for buy-side / sell-side liquidity.
- Who it is for: forex and swing traders, and people who follow ICT-style trading channels and are not technical enough to run a scanner.
- Why it is different from TradingView scripts: one place with everything already scanned. No script to load, no chart to open.

## 2. Goals

1. Real users. This is the biggest goal, and it goes on Edwin's resume.
2. Show the ability to build something for many users, with real system design depth.
3. GitHub stars are a bonus only.
4. Charging comes later. Build everything first with nothing charged.

## 3. Where things stand

Checked against the repo on 2026-12-29. Updated 2026-12-30, after the desktop PC's uncommitted work from 2026-12-28 was merged in.

- Local folder: `BS Liquidity\bs-liquidity` on Edwin's Windows desktop (PowerShell). The repo is the inner folder. On the desktop PC the repo is the `BS Liquidity` folder itself.
- GitHub repo: `edwin-lin777/bs-liquidity`, public, personal account. Branch `main`. On 2026-12-30 GitHub has 10 commits. Two more sit on the desktop PC, not pushed: the level saving and its merge.
- Supabase project: created. Read on 2026-12-29: 25 markets, about 60,000 candles, 13 runs logged since 2026-12-28.
- The database has a `levels` table (913 rows, all written on 2026-12-28 from the desktop PC) and a `unit_size` column on `markets`. The script changes and the SQL that made them were uncommitted on that PC until 2026-12-30. They are now in the repo there, not yet on GitHub, so GitHub's timer still runs the older script that saves candles only.
- Those 913 levels were made on 2026-12-28 with touches needing at least 4 candles in between. Since 2026-12-30 `scan.py` needs at least 3, so the stored levels are one setting behind until the next run that saves.
- Vercel project, Resend account: cannot be seen from the repo. Edwin to confirm.
- Where work stopped (2026-12-31): the script is live on GitHub with weekly levels, the new score and the Yahoo fallback, and Supabase holds levels made with it. What is left on the backend is the 15-minute timer, which waits on Edwin: the steps are in `TIMER_SETUP.md`. Open: nearness to price on the board, and forex prices (section 15).

| Part | State |
|---|---|
| Intake: `load_candles`, `fetch_candles`, `fetch_with_retry`, `build_4h`, `check_candles` | Built |
| Maths: `find_pivots`, `compute_atr`, `auto_tolerance`, `group_levels`, `level_state`, `score_level` | Built, with 77 tests in `job/tests/test_levels.py`. `find_levels` chains them and the run calls it |
| Run and store: `scan_market`, `main`, `save_results`, `log_run` | Built, with 42 tests in `job/tests/test_scan.py`: saving, `build_4h`, `build_1w`, the candle check, fetching with Yahoo faked, `log_run` and `main`. A run fetches, checks and saves candles, finds and saves levels, and writes each market's status and one run row |
| Migration 001 | Creates `markets`, `candles`, `market_status`, `runs`. It has no `levels` table and no `pivots` table |
| Timer | `.github/workflows/scan.yml`, set to every 15 minutes at :05, :20, :35 and :50. The `runs` table shows only 13 runs in the first two days, hours apart |
| The board | Built in `web/app/board`, on made-up data from `web/lib/sample.ts`. The approved source is saved in `web/design/board.html` |
| Landing page | Built in `web/app/page.tsx` |
| Reading from Supabase | Not built. `web/lib/supabase.ts` does not exist. `web/lib/data.ts` holds the types and reads from `sample.ts` |
| Logins, email, alerts | Not built |

What is missing before the board can show real levels:

1. Done 2026-12-29: `supabase/migrations/002_levels.sql` records the `levels` table and `markets.unit_size` that the database already has. Corrected 2026-12-30: six columns are `smallint`, as in the database.
2. Done in the repo on 2026-12-30: the run calls the maths and saves levels. It is not pushed, so the levels in the database have not changed since 2026-12-28.
3. Done in the repo on 2026-12-30: `save_results` sends `markets.unit_size`. There is no price step anywhere.
4. Done in the repo on 2026-12-30: the run writes `market_status.atr_1h`, the newest 1H ATR as a price distance, for every market that scanned well. The board uses it to break ties in the ranking. `market_status.tolerance` stays empty: the board takes the ± from each level's own `tolerance`.
5. `web/lib/supabase.ts`, then one changed line in `web/lib/data.ts`.

## 4. Stack

| Part | Tool | What it does |
|---|---|---|
| Frontend | Next.js on Vercel, Edwin's own domain | Landing page and the board |
| Users and data | Supabase | Logins and watchlists, plus the levels the script finds |
| Scanner | Python script (yfinance, pandas) | Grabs candles, finds equal highs and lows, saves them |
| Timer | GitHub Actions (cron) | Runs the script every 15 minutes |
| Email | Resend | Login links and alerts, added after the core works |
| Tests | pytest | Tests on the maths functions |

There is no server of Edwin's own. Alerts run inside the script.

## 5. Accounts and keys

| Account | Sign up with | Why |
|---|---|---|
| GitHub | Personal email (`edwin-lin777`) | Repo and commits show on his profile |
| Vercel | "Continue with GitHub", the personal GitHub | The free plan only deploys commits made by the account owner |
| Supabase | BS Liquidity email | No link to who pushes |
| Resend | BS Liquidity email | Only sends from his domain |

- The git email on the PC must be the personal one on his GitHub account.
- The repo stays under the personal account, not an organization.
- On Vercel, Root Directory is `web`.
- Keys live in a `.env` file that git ignores, and in GitHub's and Vercel's settings.
- The license is MIT, chosen 2026-12-31. The text is in `LICENSE`.

## 6. Repo layout

```
bs-liquidity/
  job/                          BACKEND
    scan.py                       the script, all 15 functions
    requirements.txt              the Python libraries it needs
    tests/test_levels.py          tests for the maths functions
  supabase/
    migrations/001_tables.sql     creates the database tables
  .github/workflows/
    scan.yml                      runs scan.py every 15 minutes
  web/                          FRONTEND (exists)
    app/page.tsx                  landing page
    app/board/page.tsx            the board
    lib/supabase.ts               reads levels from Supabase
  README.md
  CLAUDE.md
  PLAN.md
  .gitignore
```

Edwin thinks of it as 2 parts: a frontend of 3 files, and one Python script.

## 7. The Python script

At the top of `scan.py` sits one list, `MARKETS`: the 25 markets with their Yahoo ticker, group and unit. Settings that may change also sit at the top (see section 9).

| # | Function | Stage | Purpose |
|---|---|---|---|
| 1 | `main` | Run | Starts everything. Loops over the 25 markets, then saves and logs |
| 2 | `scan_market` | Run | Does all the steps below for one market. If it fails, it returns nothing and the run carries on |
| 3 | `load_candles` | Intake | Reads the candles already stored in Supabase |
| 4 | `fetch_candles` | Intake | Gets the newest candles from Yahoo |
| 5 | `fetch_with_retry` | Intake | Tries again when Yahoo says slow down (waits 1s, 2s, 4s plus a random bit), gives up after 5 tries |
| 6 | `build_4h` | Intake | Makes 4H candles out of 1H candles (yfinance has no 4h) |
| 7 | `check_candles` | Check | Rejects data that is empty, too short, out of date or has gaps |
| 8 | `find_pivots` | Maths | Finds the swing highs and swing lows |
| 9 | `compute_atr` | Maths | Measures how much the market normally moves |
| 10 | `auto_tolerance` | Maths | Turns that into the ± amount for "equal" |
| 11 | `group_levels` | Maths | Groups pivots into equal highs and equal lows |
| 12 | `level_state` | Maths | Labels each level untouched, tapped, swept or broken |
| 13 | `score_level` | Maths | Gives each level a score out of 100 |
| 14 | `save_results` | Store | Writes everything to Supabase in one step, safe to run twice |
| 15 | `log_run` | Store | Records what was fetched, what failed, how long it took |

Later: `send_alerts`, once logins exist.

Added while building (2026-12-28): `find_levels` runs functions 8 to 13 on one timeframe's candles and returns rows ready to save. `round_half_up` and `time_without_weekends` are small helpers.

Added 2026-12-30: `build_1w` makes weekly candles out of daily candles, the way `build_4h` makes 4H out of 1H. Weeks start on Monday. A week counts once its last trading day is in: Friday, or Sunday for crypto.

## 8. How the data moves

Load stored candles, fetch new ones, join, check, do the maths, save.

- If a market's data fails the check, that market is skipped and its old levels stay. It is marked stale.
- Saving happens once, at the end of the run.
- The maths runs once per market per timeframe: 125 small calculations per scan (25 markets x 5 timeframes). The first version redoes all 125 every run.
- Weekly (1W) was added on 2026-12-30, after Edwin pointed at a USDCHF equal high near 0.9245 with touches in Oct 2023, Apr 2024 and Jan 2025. The daily scan sees about a year and could not find it. The first weekly scan of a market fetches 5 years of daily candles once to build its weekly history. After that, new weeks are built from the stored daily candles. Weekly needs `supabase/migrations/003_weekly.sql` run first.
- ATR and the ± are worked out per market per timeframe, from that timeframe's own candles. Changed 2026-12-28. Before, it was once per market from 1H candles.
- `level_state` is rechecked every run on every timeframe.
- Each timeframe has its own pivots. A 4H level is made only of 4H pivots.
- First run fetches the history: about 5 days of 15m, 60 days of 1H, a year of daily. Later runs fetch only recent candles with a small overlap.
- The script starts fresh on GitHub each run, so it reads stored candles back from Supabase.
- Storing every candle builds a longer 15m history than Yahoo keeps. The backtest needs that.
- Only closed candles count.

yfinance limits: 15m history goes back about 60 days, 1h about 730 days.

## 9. How levels are found

| Rule | Value now | Notes |
|---|---|---|
| Swing pivot | 2 bars each side, closed bars only | Setting `PIVOT_BARS`. Edwin chose 2 on 2026-12-28. The backtest should compare 2 and 3 |
| ± (tolerance) | 0.2 x the ATR of the level's own timeframe, rounded to the market's unit | Setting `TOLERANCE_MULTIPLIER`. Changed 2026-12-28 from 0.4 x the 1H ATR, which was about 9 times wider on 15m than the common TradingView rule (LuxAlgo: 0.1 x ATR(200) of the chart's timeframe) |
| Grouping | Pivots within ± of each other, with no price beyond the level between touches. Two touches need at least 3 candles in between. Closer swings count as one touch, and the further one is kept | Setting `MIN_BARS_BETWEEN_TOUCHES = 4`. Set 2026-12-30 from Edwin's 10-level check: 2 candles between was too close (rows 2 and 9), 3 between was fine (rows 4 and 10). It was 3 at first, then 5 from 2026-12-28 |
| Minimum touches | 2 | More touches raise the score only |
| States | untouched, tapped, swept, broken | In the code now: broken = a candle closes beyond the level. Swept = a wick goes beyond and closes back. Tapped = price left the ± zone, came back into it and did not pass the level. Edwin can still change these (section 15) |

- A pivot is never removed. It is a fact about the past.
- A level that price breaks gets the state "broken". It comes off the board and its row stays in the database, because the backtest needs finished levels.
- The board lists untouched and tapped levels, and tapped ones get a mark. Swept and broken levels come off the board and their rows stay. Decided 2026-12-30. The approved board design lists only untouched levels, so the mark for tapped is new.

Units by group: Forex in pips, Crosses in pips, Indices in handles, Commodities in ticks, Crypto in dollars.

### Score, out of 100

| Part | Board label | Weight |
|---|---|---|
| Touches | Touches | 30% |
| Tightness | Lines up | 15% |
| Timeframe | Timeframe | 20% |
| Rejection | Clear swings | 35% |

These are the weights since 2026-12-31. The saved board's mockup used 35, 25, 20 and 20.

Checked example from the saved board (silver, 4H): Touches 88, Lines up 57, Timeframe 80, Clear swings 100.
0.35(88) + 0.25(57) + 0.20(80) + 0.20(100) = 81.05, shown as 81.

Since 2026-12-30 the timeframe points are a ladder, and since 2026-12-31 the weights and Clear swings changed too, so this example no longer applies as written. With the new weights, parts of 88, 57, 60 and 100 score 30% of 88 + 15% of 57 + 20% of 60 + 35% of 100 = 81.95, shown as 82. The saved board's mockup still shows the old numbers.

`score_level` uses the saved board's formulas (2026-12-28). Touches: 45, 72, 88 for 2, 3, 4 touches and 100 for 5 or more. Lines up: 100 x (1 - spread / ±). Timeframe: 20, 40, 60, 80, 100 for 15m, 1H, 4H, 1D, 1W. Edwin's rule from 2026-12-30: a higher timeframe takes priority. It was 40, 60, 80, 100 on the saved board, with no weekly. Clear swings (since 2026-12-31): half is the average pullback between touches in ATRs, with 6 ATRs as full marks, and half is the average number of candles between touches, with 30 as full marks. Before, it was the pullback alone with 2.5 ATRs as full marks. The weights are whole percentages so the total is exact. All are settings at the top of `scan.py`, and Edwin can still change them (section 15).

The board's reason line uses the Clear swings bar: "clear swings" at 70 and up, "some movement" at 40 to 69, "little movement" below 40.

## 10. Database tables

| Table | One row is | Columns | Unique by |
|---|---|---|---|
| `markets` | one of the 25 markets | symbol, name, group, Yahoo ticker, TradingView symbol, unit, decimals, unit size | symbol |
| `candles` | one candle | market, timeframe, time, open, high, low, close | market + timeframe + time |
| `pivots` | one swing high or low | market, timeframe, time, side, price | market + timeframe + time + side |
| `levels` | one equal high or low | market, timeframe, side, price, touches, first touch, last touch, every touch's time and price, spread, state, score, the four score parts, ± used, active, updated | market + timeframe + side + first touch |
| `market_status` | latest facts about one market | market, last price, 1H ATR, current ±, last good update, stale | market |
| `runs` | one run of the script | started, finished, status, markets that worked, markets that failed | run id |

Later tables: `watchlists` (user, market), `alert_rules` (user, market, timeframe, trigger), `alerts_sent` (user, level, when, unique key). Supabase's built-in table holds the users.

- The "unique by" columns are what make the script safe to run twice.
- A level keeps one row for its whole life and is updated in place.
- Every scan saves all the levels it finds for the markets that scanned well. A level the scan no longer finds gets `active` set to false. Rows are never deleted. The board should read active levels only.
- `market_status` lets the board show a stale market honestly.
- The ± is now per timeframe, so it is stored on each level ("± used"). `market_status.atr_1h` is written on every run since 2026-12-30. The current ± column in `market_status` stays empty.
- `pivots` is optional. It only matters if the ± stepper is added to the board.
- Only the script writes. The board reads `levels` and `market_status`, plus `candles` for one market when a row is clicked.
- Rough size: about 3,000 new candle rows a day (an estimate), well inside Supabase's free 500 MB.

## 11. System design concepts to build in

Every concept here solves a problem this app really has. Left out on purpose: Kafka, microservices, Kubernetes, database sharding.

| Where | Term | Plain name | What it does here |
|---|---|---|---|
| Python script | Exponential backoff + jitter | Retry with backoff | When Yahoo throttles: wait 1s, 2s, 4s plus a random bit, give up after 5 tries. Only retry errors that can succeed, not a wrong ticker |
| Python script | Fault isolation | One bad market can't sink the run | Skip that market, keep its last good data, mark it stale, carry on |
| Python script | Idempotency | Safe to run twice | Saving the same candles twice gives the same rows, not duplicates |
| Python script | Adapter | Swappable data source | Yahoo sits behind one small piece, so replacing it touches one place |
| Database | Atomic publish | Goes live in one step | A run is written in full, then switched live at once |
| Database | Precompute on write | Compute once, read many | Levels are worked out by the script and stored, so a page view is a lookup |
| Logins | Row-level security | Users only see their own data | The database itself blocks reading another user's watchlist or alerts |
| GitHub Actions | Concurrency lock | No overlapping runs | A late run can't collide with the next one |
| Email alerts | Outbox pattern | Alerts wait in a queue | Alerts go into a table first and a sender works through it with retries |
| Email alerts | Idempotency key | No duplicate emails | Each alert has a unique key, so a rerun can't send it again |
| Watching it | SLO | Freshness target | A stated goal for how old the data may be, measured and shown |
| Watching it | Run log | Every run recorded | What was fetched, what failed, how long it took |
| Site | Cache invalidation | Cache refreshed on new data | Pages are cached, and the script tells the site when new data lands |
| Site | Graceful degradation | Honest when data is old | The board shows when it last updated and flags markets that fell behind |

The README should get a short "Design decisions" section: one paragraph per concept, the failure it prevents and what was given up for it.

## 12. Build order

| # | Build | Why here |
|---|---|---|
| 1 | Yahoo test: `fetch_candles`, `fetch_with_retry` and the 15-minute timer | Biggest risk. Run it a few days to see if Yahoo blocks GitHub |
| 2 | The six maths functions with tests | Needs no internet or database. Can be built while the test runs |
| 3 | Supabase tables | Somewhere to put the results |
| 4 | The rest of the script: `check_candles`, `build_4h`, `load_candles`, `save_results`, `log_run`, `scan_market`, `main` | Joins steps 1 to 3 into one working scan |
| 5 | Frontend: the board first, then the landing page | Now there is real data to show |
| 6 | Logins and email (Resend), then alerts | Only matter once the board works |
| 7 | Watch it: job check, errors, analytics, load test | |
| 8 | Charge, later: checkout, licensed data | |

If step 1 shows Yahoo blocking the runs, only the fetch functions change.

## 13. Frontend

Edwin does not need to read the frontend. Do not redesign it.

### The board ("main page")

- Saved, approved copy with its exact HTML, CSS and JavaScript: https://claude.ai/artifact/11dmKgkQ2uuqh9jRbf2jRU
- Claude Code cannot open that link. Edwin needs to save the page's source into the repo before step 5.
- One page, no tabs. A ranked list on the left, a detail panel on the right (430px wide).
- Top bar: logo, "BS Liquidity", a "Search market" box, a dark "GitHub" pill.
- Group pills: All, Watchlist, Forex, Crosses, Indices, Commodities, Crypto.
- Second row: timeframe chips 15m, 1H, 4H, 1D (any mix, at least one on), plus a fifth chip for 1W that the approved design does not have yet (decided 2026-12-30); Both / Highs / Lows; the ± button; a count such as "188 levels".
- List order: highest score first. Ties go to the level nearer to price. No other sort.
- 12 rows, then "Show more" adds 12.
- Columns: rank, star, market, timeframe, side, level, Away, Hits, Score. No letter grades.
- Detail panel: header, chart with the level line and a band for the ±, Away / Touches / Age, the per-market ± row, a reason line, four bars (Lines up, Clear swings, Touches, Timeframe), "Copy" and "TradingView" buttons.
- Watchlist is remembered per browser until logins exist.
- The board shows "updated X min ago". No fake ticking prices.

### The landing page

- Approved design, "Depth": https://claude.ai/artifact/7SwLSwajNthtpqoo2KZCM8
- Plain HTML, CSS and script, so it ports to Next.js directly. Animated parts become client components.
- Respect the device's reduced-motion setting in the real build.

### Look

- Fonts: Geist and Geist Mono.
- Landing page colours: EQH red, EQL blue. The board is still blue and amber. Whether the board moves to red is not decided.

## 14. Limits and risks

- yfinance is unofficial. Yahoo throttles by IP with no published limits, and its data is for personal use. At 96 runs a day the script must retry, fetch only what changed, and keep the last good data when a run fails.
- Plan to move to a licensed data feed before charging. Real CME futures data with display rights is far too expensive at a $5 price.
- On 2026-12-30 Yahoo returned no data for every futures market when asked for 5 days of 15m or 1H candles, while a month's window worked. The run then stopped after three failures in a row and never reached crypto. Since 2026-12-31 an empty short window is asked again once as a longer one (`LONGER_FETCH`), and only refusals from Yahoo, not "no data", count toward stopping a run early.
- GitHub's own timer ran the scan every 4 to 9 hours in its first three days, not every 15 minutes. All its runs succeeded, so Yahoo was not blocking GitHub. `supabase/migrations/004_timer.sql` has Supabase start the run instead.
- GitHub scheduled runs can be late. If runs are often late, Supabase's own timer can start the GitHub run.
- Vercel's free plan is non-commercial. Moving to Pro is part of turning on charging.
- Supabase free projects pause after 7 days of low activity. A script writing every 15 minutes should keep it active.
- Resend free plan: 3,000 emails a month, max 100 a day. Send one digest per user per day where possible.

### Kept ready for charging later

- A `plan` field on each user and one "can this user do X" check on the server. It answers yes for everyone for now.
- The data fetch is one swappable piece.
- Sending an email is one function.

## 15. Open decisions (ask Edwin, do not pick)

1. The exact line between tapped, swept and broken. Example: a wick through and a close back is swept, a close beyond is broken.
2. Decided 2026-12-30: the board shows untouched and tapped levels, tapped with a mark. Swept and broken come off. The script still saves all four states.
3. Where the Touches part of the score tops out (for example full marks at 5 touches).
4. The formulas for the four score parts, and the weights. Edwin's idea for the ranking is "cleanest structure".
5. The multiplier in the ± rule. Set to 0.2 x the own-timeframe ATR for now (2026-12-28). The backtest may change it.
6. Pivot bars each side: 2 or 3. Set to 2 for now (2026-12-28). The backtest should compare them.
7. The full list of 25 markets with their Yahoo tickers. The saved board's source has the market names; the tickers need confirming.
8. Does v1 ship with auto ± only, or with the ± stepper on the board? Suggested: auto only, and store pivots so the stepper can be added later.
9. Where the paywall goes. Edwin's idea: free for 3 markets, $5 a month for all 25. Suggested instead: whole board free, $5 for alerts and saved setups.
10. Stripe directly or a merchant of record.
11. The license. Decided 2026-12-31: MIT.
12. How far apart two touches must be. Decided 2026-12-30: at least 3 candles in between (`MIN_BARS_BETWEEN_TOUCHES = 4`). Closer swings are one touch. This fits all ten of Edwin's answers on the 10-level check. It was 5 from 2026-12-28 to 2026-12-30.
13. Forex prices. Measured 2026-12-30: Yahoo's forex highs and lows differ from TradingView's OANDA prices, by 1 to 4 pips on most candles and up to 22 pips on daily ones. Futures match to the tick. Keep Yahoo for forex, or switch the source for those 13 markets.
14. Decided 2026-12-31 for "bigger" levels (Edwin: big touches, big gaps, relatively clean). Clear swings now counts the size of the pullback and the time between touches, and counts for 35% of the score. Lines up dropped to 15% because Yahoo's forex feed sometimes repeats a price, which gave fake perfect scores there. The USDCHF weekly equal high he circled went from 97th to 17th of 229. Still open: nearness to price. Edwin also said that level mattered because it was closer to price. The score does not look at distance, so the top of the list still holds weekly levels far from price. `market_status` has `last_price` and `atr_1h`, so the board can sort or filter by distance without a script change.

## 16. What sets the level finder apart

Edwin approved all three:

1. A quality score for each level.
2. Scanning many markets and timeframes in one call.
3. A backtest showing how often levels actually get swept.
