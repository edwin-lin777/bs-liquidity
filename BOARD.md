# BS Liquidity: the board (main page) spec

## Current look: "Desk" (chosen 2026-12-30)

Edwin picked "A, Desk" out of three more professional versions, then asked for real-looking market icons. It is built in `web/app/board/`. Where this section and the older sections below disagree, this section wins.

- Source of the look: `web/design/board-desk.html`. The three options side by side: `web/design/board-options.html`.
- A dense table with the detail panel attached on the right (400px), not floating cards. White background, thin lines, 6px corners, no pills.
- Top bar: logo, the market groups as plain tabs, search, GitHub link.
- Filter bar: timeframes 15m, 1H, 4H, 1D, 1W, then Both / Highs / Lows, then the count.
- Columns: rank, star, market icon, market, TF, side, level, Away, Hits, Score.
- Side is coloured text, EQH blue and EQL red. No arrows, no pills. Changed 2026-12-31 at Edwin's word: it was amber and blue. The emails use the same pair.
- Units are spelled out: "+346 handles", not "+346h".
- The same level found on two timeframes is one row: "4H +1D".
- Tapped levels stay on the board with a small "tapped" tag.
- The ± is the fourth figure in the panel ("Equal within"). The "± Auto" button and its box are gone.
- A status bar along the bottom: "Updated X min ago" and how many markets are fresh. It reads "Sample data" until the board reads Supabase.
- Market icons, hand-drawn in `MarketIcon.tsx`: two round flags for a currency pair (first currency in front), gold and silver bars, an oil drop, a gas flame, coin logos for crypto, coloured number badges for indices.
- 20 rows, then "Show more" adds 20.

Built 2026-12-31: "Get emails" (sign in with Google or an email link, pick markets, one email a day with the cleanest levels). The dialog is `web/app/board/Emails.tsx`, the sender is `job/emails.py`, and the steps that need Edwin's accounts are in `EMAIL_LOGIN_SETUP.md`. The flow was designed in `web/design/board-desk.html`.

Added 2026-12-31: the dialog also asks when to email (every day, or only on days a new level appears, never more than one email a day), which timeframes, and how clean (Super 60+, Decently 50+, Kinda any score). The cut-offs live in `job/emails.py` (`CLEAN_SCORE`) and `web/lib/account.ts`. Nine real examples are drawn in `web/design/clean-examples.html`.

Added 2026-12-31: a closeness filter on the board's filter bar (Any distance, Super close, Kinda close, Far). Distance is counted in typical candles of the level's own timeframe: super close is within 3, kinda close within 10, far is beyond 10. It only hides rows, the order stays highest score first. This is Edwin's answer to the open question about levels far from price.

Added 2026-12-31: the board needs a sign-in. A signed-out visitor sees it blurred behind a sign-in box that cannot be closed. One Google sign-in and the box is gone and the board is theirs. Anyone already signed in to Google in their browser also gets Google's one-click prompt, so they need not go through the button. Emails are a separate, optional step behind the "Get emails" button, which opens the same market and choices dialog as before. It is a soft wall, Edwin's choice: it hides the page, and the levels stay readable from the database with the public key. "Email me a link" is hidden (`EMAIL_LINK_WORKS` in `web/app/board/Emails.tsx`) until Resend is Supabase's mail sender, so for now sign-in is Google only.

Added 2026-12-31: a settings menu. A cog sits at the right of the top bar. It opens a small menu with the user's Google photo (or the first letter of their name), name and email, then "Email settings" and "Sign out". "Email settings" opens the email dialog, which now has an on and off switch at the top. The "Get emails" button in the top bar is gone, at Edwin's word: the cog is the one way in. Off is saved as neither "when" choice in `email_settings`, which `job/emails.py` already reads as no email, so the markets are kept and no table changed.

The board reads the real tables through `web/lib/supabase.ts` once `web/.env.local` holds the publishable key. Without it the board shows made-up levels and says "Sample data".

The sections below describe the first board, saved 2026-11-10.

Saved 2026-11-10, exported 2026-12-28. Edwin said this is "fine for now" and asked for the page to be remembered exactly. The mockup runs on simulated data.

When Edwin says "main page", "home page" or "the board", he means this page.

## Use the saved copy, do not redesign

- Saved copy with the exact HTML, CSS and JavaScript: https://claude.ai/artifact/11dmKgkQ2uuqh9jRbf2jRU
- To reproduce the page, copy from that source. Do not rebuild it from this description.
- Claude Code cannot open that link. Edwin saves the source into the repo first.
- Colours, fonts and the logo are in `DESIGN.md`.

## What the saved page shows

- Top bar: C1 logo, "BS Liquidity", search box "Search market", dark "GitHub ↗" pill. No tabs.
- Pills: All (active), ★ Watchlist, Forex, Crosses, Indices, Commodities, Crypto.
- Second row: 15m, 1H, 4H, 1D all on; Both selected next to ▲ Highs and ▼ Lows; "± Auto"; "188 levels" on the right.
- Blue hint strip: "Cleanest levels first. Click one to see why." with an ✕.
- List headings: #, Market, TF, Side, Level, Away, Hits, Score (?). No grade column.
- The twelve rows, in order: SI 4H EQL 32.56 (81), NQ 1H EQH 21,195.75 (81), EURUSD 1D EQH 1.10082 (80), USDCAD 1D EQL 1.37987 (78), RTY 15m EQL 2,226.6 (78), SI 1D EQL 31.95 (77), EURAUD 1D EQH 1.68589 (77), YM 15m EQH 42,557 (76), EURUSD 4H EQH 1.10082 (76), NQ 1D EQH 21,556.00 (75), SOL 4H EQL 152.69 (75), CADJPY 1H EQH 110.772 (75). Then "Show more".
- Row 1 (SI 4H) is selected. The panel shows: SI, 4H, ▼ EQL, star off; the chart with the level at 32.56 and price at 33.60; Away −10.4t, Touches 4, Age 32d; "SI equal within" − ±1.0t + Auto; "Score 81. 4 touches within 0.4t of each other, clear swings between them, on the 4H."; bars Lines up 57, Clear swings 100, Touches 88, Timeframe 80; buttons "Copy 32.56" and "TradingView ↗".

These rows are sample data. The real board shows what the script finds.

## Shape of the app

- One page, the board. No tabs.
- Layout "A, list + panel": a ranked list of levels on the left, a detail panel for the selected level on the right (430px wide).
- Removed along the way: the Tight / Normal / Loose control, the sort buttons, the Board / Method / How it works tabs, and the A / B / C grade chips.

## Top bar

- Left: the C1 logo (28px) and the wordmark "BS Liquidity".
- Right: a search box with the placeholder "Search market" (filters the list by symbol as you type), then a dark "GitHub ↗" pill.

## Controls

Row 1, market groups as pills: All, ★ Watchlist, Forex, Crosses, Indices, Commodities, Crypto. The active one is a dark pill.

Row 2:

- Timeframe: 15m, 1H, 4H, 1D. Any mix can be on; at least one stays on.
- Side: Both, ▲ Highs, ▼ Lows.
- The ± button (see below).
- Right-aligned count, for example "188 levels".

## The list

- Order: cleanest structure first (highest score). Ties go to the level nearer to price. There is no other sort.
- Shows 12 rows, then a "Show more" button that adds 12.
- Columns: rank, watchlist star, market, timeframe, side pill (▲ EQH amber, ▼ EQL blue), level price, "Away" (signed distance from current price in the market's unit: p pips, h handles, t ticks, $ dollars), "Hits" (one dot per touch, up to five), and "Score" (a bar plus the number out of 100). No letter grades.
- Clicking a row selects it and fills the detail panel. Clicking the star adds or removes the market from the watchlist.
- Empty state text: "Nothing here".

## Help for new users

- First visit only: a blue strip above the list reads "Cleanest levels first. Click one to see why." with an ✕ to dismiss.
- A "?" beside the Score heading opens: "Higher is cleaner: the touches line up, price swung away between them, there are more of them, and the timeframe is bigger." with a link "Full scoring rules on GitHub ↗".
- Every level explains its own score in the detail panel (see the reason line).
- The full detection and scoring rules live in the GitHub README and in a short section of the landing page, not in the app.

## Detail panel

From top to bottom:

1. Header: market, timeframe, side pill, watchlist star.
2. Chart: candles, the level as a line in the side's colour, a faint band for the ± amount, a circle on each touch, a dashed line at the current price, and price tags for the level and the current price.
3. Three figures: Away, Touches, Age.
4. Per-market ± row: "NQ equal within", minus, the value (for example ±45h), plus, and an "Auto" chip. The chip is dark while the market is on auto; clicking it clears a custom value.
5. Reason line, for example: "Score 81. 4 touches within 0.4t of each other, clear swings between them, on the 4H." The middle phrase is "clear swings" at 70+, "some movement" at 40 to 69, "little movement" below 40 on the Clear swings bar.
6. Four bars, each 0 to 100: Lines up, Clear swings, Touches, Timeframe.
7. Two buttons: "Copy 21,195.75" (copies the number and changes to "Copied") and "TradingView ↗" (opens that market at that timeframe).

## The ± filter

- The button reads "± Auto", or "± Custom" once any value has been changed.
- It opens a popover titled "Equal within" with one row per group: Forex in pips, Crosses in pips, Indices in handles, Commodities in ticks, Crypto in dollars.
- Each row has minus and plus buttons. A row that has not been touched shows the range auto is using, in muted text (for example "± 3.5 to 17").
- Steps: 1 below 20, 5 from 20, 25 from 100. The minimum is 1.
- "Reset to auto" clears every group value and every per-market value. "Done" closes the popover.
- Order of precedence: a market's own value, then its group's value, then auto.
- Auto is 0.4 x the market's 1H ATR, rounded to the market's unit.
- Known limit: one number per group does not suit every market in it (25 handles is wide for RTY and narrow for NQ). That is why the per-market row exists.

Backend note: if the first version ships with auto ± only, the ± stepper is hidden or shows auto values only. This is an open decision in `PLAN.md`.

## Watchlist

- A star on any row or in the panel header.
- "★ Watchlist" in the group pills shows only starred markets.
- No accounts in the first version, so it is remembered per browser.

## Scoring

- Score out of 100: Touches 35%, Lines up (tightness) 25%, Timeframe 20%, Clear swings (rejection) 20%. Shown as a number and a bar only.
- Edwin's idea for the ranking is "cleanest structure". A reweight toward Lines up and Clear swings was suggested but not decided.

## Still open for the board

- The scoring weights, and Edwin's own definition of a clean level.
- A per-market page (for example /NQ) and whether the grid view becomes a second view.
- A phone layout.
- Level states (tapped, swept, broken) are not shown in the mockup. It only lists untouched levels.
- Whether the board gets a more professional rework (see `DESIGN.md`).
- Points raised in the landing chat about the current board: it is pill-heavy, shows the same level twice on different timeframes (EURUSD 1.10082 on 1D and 4H), uses cryptic unit letters, and has no data-freshness note.

Added 2027-01-02: the email question after sign-in. Someone who has just signed in through the wall and has no markets saved gets the email page next, headed "Want the cleanest levels by email?", with Skip and "Start emails". A remembered member goes straight to the board. The Skip and main button row stays on screen while the page scrolls. Small wording fixes from a new-user read-through: the table column "Hits" is now "Touches" to match the panel, the status bar says "11 of 25 markets up to date", and "tapped", EQH and EQL explain themselves on hover.
