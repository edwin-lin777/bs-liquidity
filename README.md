# BS Liquidity

Equal highs and equal lows across 25 markets and five timeframes, ranked on one page.

**[www.bs-liquidity.com](https://www.bs-liquidity.com)**

![The landing page: price as a waterline, equal highs above it and equal lows below](docs/landing.png)

BS stands for buy-side and sell-side liquidity. A script checks every chart so a trader does not have to. It finds each equal high and equal low, scores how clean it is, and the board lists the ones price has not taken yet. It can also email you the new ones, at most once a day.

The board is free. It asks for a Google sign-in.

## What counts as an equal high

When price makes two or more swing highs at almost the same price, stop orders pile up just above them. That pile is buy-side liquidity. Equal lows are the mirror: sell-side liquidity resting below.

```
 equal high  - - - - - - o - - - - - - - - - o - - - - - - - -   buy stops rest above
                        / \                 / \
                       /   \               /   \
                  /\  /     \        /\   /     \
                 /  \/       \      /  \ /       \
            /\  /             \    /    v         \
           /  \/               \  /                \___   price now
                                \/
```

The rules, as they are in [`job/scan.py`](job/scan.py):

| Rule | Value |
|---|---|
| A swing high | A candle whose high beats the 2 candles before it and is not beaten by the 2 after. Wicks count, not bodies |
| "Equal" | The highs sit within ± 0.2 x ATR(14) of that same timeframe, rounded to the market's unit (pips, handles, ticks, dollars) |
| How many | 2 or more. More touches only raise the score |
| Spacing | Swings fewer than 4 candles apart are one touch, not two |
| Clean between | No candle between two touches went beyond the level |
| The level's price | The highest of the highs, or the lowest of the lows. That is where the orders sit |
| Timeframes | Never mixed. A 4H level is made only of 4H swings |
| Candles | Closed candles only |

Every number in that table is a named setting at the top of `scan.py`.

## What happens to a level

After its last touch, each level is labelled again on every run.

| State | Meaning | On the board |
|---|---|---|
| untouched | Price has not come back | Yes |
| tapped | Price left, came back within the ±, and did not pass | Yes, with a "tapped" tag |
| swept | A wick went through and the candle closed back | No |
| broken | A candle closed beyond it | No |

A level that comes off the board keeps its row in the database. A later backtest needs finished levels.

## The score

Each level gets a score out of 100, and the board runs highest first.

| Part | On the board | Weight | How it is graded |
|---|---|---|---|
| Touches | Touches | 30% | 2 touches 45, 3 touches 72, 4 touches 88, 5 or more 100 |
| Tightness | Lines up | 15% | 100 when every touch is at the same price, 0 when they span the whole ± |
| Timeframe | Timeframe | 20% | 15m 20, 1H 40, 4H 60, 1D 80, 1W 100 |
| Rejection | Clear swings | 35% | Half is how far price pulled away between touches (full marks at 6 ATRs). Half is how long it stayed away (full marks at 30 candles) |

## Markets and timeframes

| Group | Markets |
|---|---|
| Forex | EURUSD, GBPUSD, USDJPY, USDCHF, AUDUSD, USDCAD, NZDUSD |
| Crosses | EURGBP, EURJPY, GBPJPY, AUDJPY, EURAUD, CADJPY |
| Indices | NQ, ES, YM, RTY, FDAX |
| Commodities | GC, SI, CL, NG |
| Crypto | BTC, ETH, SOL |

Timeframes: 15m, 1H, 4H, 1D and 1W. The 4H candles are built from 1H and the weekly ones from daily, not fetched. 4H candles are counted from each market's own session start, the way TradingView counts them, and weeks start on Monday.

## How it works

There is no server. A Python script runs on a timer, writes to a database, and the site reads from it.

```mermaid
flowchart LR
  Y[Yahoo Finance] -->|candles| S[scan.py<br/>GitHub Actions]
  S -->|candles, levels, run log| D[(Supabase<br/>Postgres)]
  D -->|read only| W[Next.js site<br/>Vercel]
  D --> E[emails.py<br/>GitHub Actions]
  E -->|one email a day| R[Resend]
```

| Part | Tool | Where |
|---|---|---|
| Scanner | Python, pandas, yfinance | [`job/scan.py`](job/scan.py) |
| Emails | Python, Resend | [`job/emails.py`](job/emails.py) |
| Timers | GitHub Actions | [`.github/workflows/`](.github/workflows) |
| Database, sign-in | Supabase | [`supabase/migrations/`](supabase/migrations) |
| Site | Next.js on Vercel | [`web/`](web) |
| Tests | pytest, 176 of them | [`job/tests/`](job/tests) |

One run of the scanner, for each of the 25 markets:

1. Read the candles already stored.
2. Fetch only the newest ones from Yahoo and join them on.
3. Check the result: not empty, not too short, not out of date, no holes.
4. Find the swings, measure the ATR, set the ±, group the swings into levels, label each level, score it.
5. Save everything, then log the run.

The maths in step 4 is six plain functions (`find_pivots`, `compute_atr`, `auto_tolerance`, `group_levels`, `level_state`, `score_level`). They take data in and give data back. None of them touches the internet or the database, which is what makes them easy to test.

## Design decisions

Each one is here because of a problem this project really has.

| Problem | What the code does | What it costs |
|---|---|---|
| Yahoo throttles without warning | `fetch_with_retry` waits 1s, 2s, 4s, 8s plus a random bit, and gives up after 5 tries. Errors that cannot succeed, like a wrong ticker, are not retried | A throttled run is slower |
| One bad market could sink a whole run | A market that fails is skipped. It keeps its last good levels and is marked stale. After 3 refusals in a row the run stops asking Yahoo | A stale market shows older levels, so the board says how many markets are fresh |
| A run can be started twice | Every table has a key and every save is an upsert, so the same run twice gives the same rows | A level is known by its first touch, which can shift (see the limits below) |
| A late run could collide with the next | Each workflow has a concurrency group, so a run waits for the one before it | Runs can queue |
| 25 markets x 5 timeframes is too much to work out per visitor | The script does the maths once and stores the answer. A page view is a read, cached for one minute | The board can be a minute behind the database |
| A visitor's browser holds a database key | The site only ever gets the publishable key. Row level security lets anyone read levels, and lets a signed-in user see only their own email choices | Every new table needs its rules written |
| An email job that reruns could send twice | Emails go into a table first, one row per user per day, and a sender works through it. Each send carries a key that Resend refuses to send twice | One more table |
| Yahoo is unofficial and may have to go | `fetch_candles` is the only function that talks to Yahoo | None yet |

## Run it yourself

### Just the site, no keys

Without any keys the board runs on made-up levels and says "Sample data". This is enough to work on the front end.

```
cd web
npm install
npm run dev
```

Then open `http://localhost:3000`.

### The tests

```
cd job
pip install -r requirements.txt pytest
python -m pytest -q
```

They need no internet and no database. The scheduled runs use Python 3.12.

### The whole thing

You need your own Supabase project, and a Resend account if you want the emails.

1. Run the files in [`supabase/migrations/`](supabase/migrations) in order, in Supabase's SQL editor.
2. Put the keys in two files. Git ignores both.

| File | Names |
|---|---|
| `.env`, at the top of the repo | `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `RESEND_API_KEY`, `EMAIL_FROM`, `SITE_URL` |
| `web/.env.local` | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_GOOGLE_CLIENT_ID` |

3. Run `python job/scan.py` once. The first run fetches the history and takes a while.
4. Start the site as above. It now shows real levels.

The secret key and the Resend key never go in `web/`. Anything the site holds can end up in a browser.

## What is in the repo

```
job/
  scan.py            finds the levels and saves them
  emails.py          sends the emails
  tests/             tests for both
supabase/
  migrations/        the database tables, 001 to 007
  email_templates/   the two sign-in emails
.github/workflows/
  scan.yml           the scan's timer
  emails.yml         runs the emails after each scan
web/
  app/page.tsx       the landing page
  app/board/         the board
  lib/               reading from Supabase, and signing in
  design/            mockups, kept for reference
```

`PLAN.md`, `BOARD.md` and `DESIGN.md` hold the decisions behind all of it, and `HISTORY.md` holds what was tried and dropped.

## Known limits

- **Prices come from Yahoo.** They can sit a little off your own chart, and Yahoo's futures data runs about 10 minutes late.
- **Levels are not instant.** The scan is set to run every 15 minutes, but GitHub's timer is often hours late. The board always shows when it last updated.
- **The board is built for a computer screen.** It scrolls sideways on a phone.
- **A level can be saved twice.** The script looks at the newest 300 candles. When a level's first touch slides out of that window, the same level can come back as a new row.
- **Nobody has measured the score yet.** It ranks how clean a level looks. A backtest of how often levels really get swept is planned, not built.

## Not advice

This shows where equal highs and lows are. It does not say price will reach them, sweep them or turn there. Nothing here is financial advice.

## License

[MIT](LICENSE). Use it, change it, run your own copy.
