# BS Liquidity: the 10-level check

Saved 2026-12-30. This is where work stopped. Edwin is checking 10 real levels on TradingView and answering yes or no on each. No code changes until he says go.

## Note added 2026-12-30, after the merge

The 10 levels below were made with touches allowed 3 candles apart. On 2026-12-30 the desktop PC's work from 2026-12-28 was merged in. That code counts swings closer than 5 candles apart as one touch (`MIN_BARS_BETWEEN_TOUCHES = 5`), which is also how the 913 levels in Supabase were made. `find_levels` in `scan.py` now does the chaining.

The same 10, rerun with the merged code on the same candles:

| Row | With the merged code |
|---|---|
| 2, 9, 10 | Not a level |
| 4 | 3 touches, score 57 |
| 1, 3, 5, 6, 7, 8 | Unchanged |

The rows below are left as they were, so the check can still answer open point 2.

Later on 2026-12-30 Edwin set the rule to at least 3 candles in between (setting 4). With that, only rows 2 and 9 stop being levels.

## Why this check exists

Before the run is wired to save levels, Edwin wants to see whether the rules in `scan.py` find what he calls an equal high or low. His answers decide the six open points below.

## How the 10 were made

- The current maths in `scan.py`, unchanged: `find_pivots`, `compute_atr`, `auto_tolerance`, `group_levels`, `level_state`, `score_level`.
- Run on the candles stored in Supabase, the newest 300 per market and timeframe (`load_candles`).
- The ± is 0.2 x the ATR at the newest candle. The script does not chain these steps yet, so this follows the plan and `test_candles_to_scored_level`.
- A throwaway script outside the repo did the chaining. Nothing was saved to the database.
- States are as of the newest stored candle: 2026-12-30 03:30 UTC (Dec 29, 7:30 pm Pacific).
- The 913 levels stored in Supabase were not used. They were made on 2026-12-28 with older settings: none has touches closer than 5 candles, and the current rule allows 3.

## The 10 levels

All dates are 2026. A touch time is when that candle opened. Score parts are in this order: touches / lines up / timeframe / clear swings. Every price is Yahoo's.

| Pick | Level | ± used | State | Score (parts) | Touch, UTC | Touch, Pacific | Touch price | Since the last touch | TradingView |
|---|---|---|---|---|---|---|---|---|---|
| 1. Highest score | USDCHF 1D EQL 0.76290 | ±12 pips | untouched | 80 (45 / 100 / 100 / 94) | Jan 28 00:00 | Jan 27 16:00 | 0.76290 | Price is 1,018 pips above it | `OANDA:USDCHF` |
| | | | | | Feb 10 00:00 | Feb 09 16:00 | 0.76290 | | |
| 2. Lowest score | ES 15m EQL 7,446.50 | ±1 handle | untouched | 35 (45 / 0 / 40 / 54) | Dec 29 23:00 | Dec 29 15:00 | 7,447.50 | Price is 13 handles above it | `CME_MINI:ES1!` |
| | | | | | Dec 29 23:45 | Dec 29 15:45 | 7,446.50 | | |
| 3. 2 touches | AUDUSD 4H EQL 0.64800 | ±2.5 pips | untouched | 77 (45 / 100 / 80 / 100) | Dec 22 02:00 | Dec 21 18:00 | 0.64800 | Price is 22 pips above it | `OANDA:AUDUSD` |
| | | | | | Dec 28 06:00 | Dec 27 22:00 | 0.64800 | | |
| 4. 4 touches | CL 15m EQH 81.41 | ±1 tick | untouched | 61 (88 / 30 / 40 / 72) | Dec 28 09:15 | Dec 28 01:15 | 81.41 | Price is 30 ticks below it | `NYMEX:CL1!` |
| | | | | | Dec 28 10:15 | Dec 28 02:15 | 81.34 | | |
| | | | | | Dec 28 11:15 | Dec 28 03:15 | 81.34 | | |
| | | | | | Dec 28 13:45 | Dec 28 05:45 | 81.37 | | |
| 5. On 15m | NQ 15m EQH 28,262.25 | ±7 handles | untouched | 53 (45 / 46 / 40 / 89) | Dec 29 03:30 | Dec 28 19:30 | 28,258.50 | Price is 196 handles below it | `CME_MINI:NQ1!` |
| | | | | | Dec 29 07:15 | Dec 28 23:15 | 28,262.25 | | |
| 6. Tapped | GC 1D EQL 3,581.6 | ±19 ticks | tapped | 64 (45 / 31 / 100 / 100) | Dec 02 05:00 | Dec 01 21:00 | 3,594.8 | The Dec 28 candle came back to 3,594.1, inside the ±, and did not pass | `COMEX:GC1!` |
| | | | | | Dec 23 05:00 | Dec 22 21:00 | 3,581.6 | | |
| 7. Swept | EURUSD 1H EQH 1.06826 | ±2 pips | swept | 55 (45 / 43 / 60 / 84) | Dec 29 01:00 | Dec 28 17:00 | 1.06815 | Dec 29 11:00 UTC (03:00 Pacific): wick to 1.06929, closed back at 1.06826 | `OANDA:EURUSD` |
| | | | | | Dec 29 08:00 | Dec 29 00:00 | 1.06826 | | |
| 8. Broken | GBPJPY 4H EQH 207.016 | ±10 pips | broken | 76 (72 / 81 / 80 / 74) | Dec 18 10:00 | Dec 18 02:00 | 207.002 | Dec 24 10:00 UTC (02:00 Pacific): high 207.118, closed above at 207.045 | `OANDA:GBPJPY` |
| | | | | | Dec 21 14:00 | Dec 21 06:00 | 206.997 | | |
| | | | | | Dec 22 10:00 | Dec 22 02:00 | 207.016 | | |
| 9. 3 candles apart | NQ 1H EQL 27,371.00 | ±15 handles | untouched | 57 (45 / 93 / 60 / 32) | Dec 18 02:00 | Dec 17 18:00 | 27,371.00 | Price is 695 handles above it | `CME_MINI:NQ1!` |
| | | | | | Dec 18 05:00 | Dec 17 21:00 | 27,372.00 | | |
| 10. Oldest untouched | EURAUD 1D EQH 1.74555 | ±25 pips | untouched | 63 (45 / 62 / 100 / 57) | Jan 14 00:00 | Jan 13 16:00 | 1.74555 | Price is 1,073 pips below it | `OANDA:EURAUD` |
| | | | | | Jan 20 00:00 | Jan 19 16:00 | 1.74461 | | |

## How to open one

1. Click the link. It opens that market on the right timeframe.
2. Press Alt+G on TradingView, type the date of the first touch, press Enter.
3. Find the candles at the touch times. For an EQL look at the bottom wicks, for an EQH the top wicks.
4. Hover a candle to read its high and low at the top left.

| # | Open |
|---|---|
| 1 | [USDCHF 1D](https://www.tradingview.com/chart/?symbol=OANDA%3AUSDCHF&interval=D) |
| 2 | [ES 15m](https://www.tradingview.com/chart/?symbol=CME_MINI%3AES1!&interval=15) |
| 3 | [AUDUSD 4H](https://www.tradingview.com/chart/?symbol=OANDA%3AAUDUSD&interval=240) |
| 4 | [CL 15m](https://www.tradingview.com/chart/?symbol=NYMEX%3ACL1!&interval=15) |
| 5 | [NQ 15m](https://www.tradingview.com/chart/?symbol=CME_MINI%3ANQ1!&interval=15) |
| 6 | [GC 1D](https://www.tradingview.com/chart/?symbol=COMEX%3AGC1!&interval=D) |
| 7 | [EURUSD 1H](https://www.tradingview.com/chart/?symbol=OANDA%3AEURUSD&interval=60) |
| 8 | [GBPJPY 4H](https://www.tradingview.com/chart/?symbol=OANDA%3AGBPJPY&interval=240) |
| 9 | [NQ 1H](https://www.tradingview.com/chart/?symbol=CME_MINI%3ANQ1!&interval=60) |
| 10 | [EURAUD 1D](https://www.tradingview.com/chart/?symbol=OANDA%3AEURAUD&interval=D) |

## Reading notes

- 1D rows: go by the date in the UTC column. On forex the matching TradingView candle may be that day or the one beside it. Yahoo's forex day runs midnight to midnight London, TradingView's runs 5 pm to 5 pm New York.
- "Ticks" on commodities are the board's unit, not exchange ticks. One unit is 1.00 on gold and 0.10 on crude. Row 6's ±19 is 19.00 in price.
- Row 2 is also exactly 3 candles apart, like row 9. Rows 4 and 10 have touches 4 apart.
- If a level sits a little off the chart, note by how much. That measures the Yahoo against TradingView gap.

## Facts from the same run

| Fact | Number |
|---|---|
| Levels found with the current rules | 1,237 (209 untouched) |
| With only 2 touches | 1,017 |
| With touches 3 or 4 candles apart | 434 (69 of the untouched) |
| Untouched levels with 4 or more touches | 6, all on 15m |
| Tapped | 8 |

The top score on the whole board (row 1) is 11 months old and 1,018 pips from price. Nothing in the score looks at age or distance.

## Edwin's answers

Given 2026-12-30, after each level was drawn on TradingView's own candles (see the next section).

| # | Yes or no | Why |
|---|---|---|
| 1 | Yes | "1 is good." He first said no ("it's broken") while checking by hand, before it was drawn |
| 2 | No | Only 2 candles between the touches. Not enough time for it to form |
| 3 | Yes | Good |
| 4 | Yes | Good |
| 5 | Yes | Good. "I like it" |
| 6 | Yes | Good |
| 7 | Yes | Good |
| 8 | Shape yes, board no | It got broken, so not that good |
| 9 | No | Same as row 2. It needs more gap between the touches |
| 10 | Kind of | "Kinda good, maybe low score." Lots of candles at the same level, but not significant |

His two general points:

- There should be a gap between touches, because sometimes there is not enough time for the level to form.
- "Significant" in his words: the candles in between hit the same level and stop.

## The TradingView check, 2026-12-30

Each level was drawn on Edwin's signed-in TradingView chart at the script's price, and TradingView's high or low was read at every touch. Forex is OANDA, futures are the CME feeds, 10 minutes delayed.

| # | Level | Yahoo touches | TradingView, same candles | Gap | On TradingView |
|---|---|---|---|---|---|
| 1 | USDCHF 1D EQL 0.76290 | 0.76290, 0.76290 | 0.76084, 0.76292 | 21 pips, then 0 | The two lows are 21 pips apart, more than the ± of 12 |
| 2 | ES 15m EQL 7,446.50 | 7,447.50, 7,446.50 | 7,447.50, 7,446.50 | None | Same |
| 3 | AUDUSD 4H EQL 0.64800 | 0.64800, 0.64800 | 0.64772, 0.64756 | 3 and 4 pips | Equal, at 0.64756 |
| 4 | CL 15m EQH 81.41 | 81.41, 81.34, 81.34, 81.37 | 81.41, 81.34, 81.34, 81.37 | None | Same |
| 5 | NQ 15m EQH 28,262.25 | 28,258.50, 28,262.25 | 28,258.50, 28,262.25 | None | Same |
| 6 | GC 1D EQL 3,581.6 | 3,594.8, 3,581.6 | 3,594.8, 3,581.6 | None | Same. Broken by the Dec 29 session, which closed at 3,556.2 |
| 7 | EURUSD 1H EQH 1.06826 | 1.06815, 1.06826 | 1.06786, 1.06802 | 3 and 2 pips | Equal and swept in the same candle, 2 to 3 pips lower |
| 8 | GBPJPY 4H EQH 207.016 | 207.002, 206.997, 207.016 | 207.012, 207.006, 207.028 | About 1 pip | Equal. Broken in the same candle, Dec 24 10:00 UTC |
| 9 | NQ 1H EQL 27,371.00 | 27,371.00, 27,372.00 | 27,371.00, 27,372.00 | None | Same |
| 10 | EURAUD 1D EQH 1.74555 | 1.74555, 1.74461 | 1.74568, 1.74686 | 1 and 22 pips | Equal, at 1.74686, 13 pips higher |

- Futures: Yahoo matched TradingView to the tick on all 13 touches.
- Forex: off on 10 of 11 touches. On 45 ordinary EURUSD 1H candles from Dec 28 to 30, Yahoo's highs were 2.3 pips above TradingView's on a typical candle and its lows 3.0 pips above. The 1H ± for EURUSD is 2 pips.
- Yahoo's forex feed sometimes repeats a price. On Dec 29 it gave EURUSD a low of exactly 1.06678 for four 1H candles in a row, where TradingView showed four different lows.
- Crypto and the DAX were not checked.

## What the answers decide

| # | Point | After the answers |
|---|---|---|
| 1 | Pivot size | No change. Every level he liked was found with 2 candles each side |
| 2 | Touches only 3 candles apart | Decided 2026-12-30: two touches need at least 3 candles in between (`MIN_BARS_BETWEEN_TOUCHES = 4`). Rows 2 and 9 are no longer levels, rows 4 and 10 stay as shown. It leaves 183 untouched levels. The code had 5 from 2026-12-28, which left 158, dropped row 10 and took one touch off row 4 |
| 3 | Swept against broken | Decided 2026-12-30: both come off the board. Both labels stay in the database |
| 4 | Tapped levels | Decided 2026-12-30: they stay on the board, with a mark |
| 5 | Age | Row 1 is 11 months old and he called it good. No limit |
| 6 | Yahoo against TradingView prices | Measured, see above. He called forex rows 1, 3 and 7 good with the line drawn at Yahoo's price. Whether to change the forex source is open |
| 7 | New: "significant" | Decided 2026-12-31, after Edwin circled a USDCHF weekly equal high and called it bigger: big touches, big gaps. Clear swings now counts the size of the pullback and the candles between touches, and is 35% of the score. Row 10 scores 44 and ranks 166th of 229. Nearness to price is still open |

## The six open points

Edwin decides these after the check. The right column is his starting position, not a decision.

| # | Point | Starting position |
|---|---|---|
| 1 | Pivot size, 2 or 3 candles each side | Keep it a setting so the backtest can compare |
| 2 | Touches only 3 candles apart | Decide after seeing rows 2 and 9 |
| 3 | Swept against broken | Both come off the board. Keep both labels in the database for the backtest |
| 4 | Tapped levels | The orders are still there, so maybe it stays on the board with a mark |
| 5 | Age | No limit yet. Show the age |
| 6 | Yahoo against TradingView prices | The check measures it |

Already decided, not to be reopened: 2 touches is a level, timeframes are never mixed, the ± is automatic per market and timeframe, the board ranks cleanest structure first with a number and a bar, a broken level comes off the board and its row stays.

## After the answers

1. List which settings at the top of `scan.py` would change and why.
2. Write the decisions into `PLAN.md`.
3. Then plan step 2: the run calls the maths and saves levels. Two things to settle there: what the `active` column means, and what happens to a level the run no longer finds.
