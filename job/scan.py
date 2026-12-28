import math
import os
import random
import sys
import time
from json import JSONDecodeError

import pandas as pd
import yfinance as yf
from dotenv import load_dotenv
from supabase import create_client
from yfinance.exceptions import YFDataException, YFRateLimitError

# symbol, name, group, Yahoo ticker, TradingView symbol, unit, decimals,
# and what one unit is worth in price (one pip, one handle)
MARKETS = [
    ("EURUSD", "Euro / US Dollar", "Forex", "EURUSD=X", "OANDA:EURUSD", "pips", 5, 0.0001),
    ("GBPUSD", "British Pound / US Dollar", "Forex", "GBPUSD=X", "OANDA:GBPUSD", "pips", 5, 0.0001),
    ("USDJPY", "US Dollar / Japanese Yen", "Forex", "USDJPY=X", "OANDA:USDJPY", "pips", 3, 0.01),
    ("USDCHF", "US Dollar / Swiss Franc", "Forex", "USDCHF=X", "OANDA:USDCHF", "pips", 5, 0.0001),
    ("AUDUSD", "Australian Dollar / US Dollar", "Forex", "AUDUSD=X", "OANDA:AUDUSD", "pips", 5, 0.0001),
    ("USDCAD", "US Dollar / Canadian Dollar", "Forex", "USDCAD=X", "OANDA:USDCAD", "pips", 5, 0.0001),
    ("NZDUSD", "New Zealand Dollar / US Dollar", "Forex", "NZDUSD=X", "OANDA:NZDUSD", "pips", 5, 0.0001),
    ("EURGBP", "Euro / British Pound", "Crosses", "EURGBP=X", "OANDA:EURGBP", "pips", 5, 0.0001),
    ("EURJPY", "Euro / Japanese Yen", "Crosses", "EURJPY=X", "OANDA:EURJPY", "pips", 3, 0.01),
    ("GBPJPY", "British Pound / Japanese Yen", "Crosses", "GBPJPY=X", "OANDA:GBPJPY", "pips", 3, 0.01),
    ("AUDJPY", "Australian Dollar / Japanese Yen", "Crosses", "AUDJPY=X", "OANDA:AUDJPY", "pips", 3, 0.01),
    ("EURAUD", "Euro / Australian Dollar", "Crosses", "EURAUD=X", "OANDA:EURAUD", "pips", 5, 0.0001),
    ("CADJPY", "Canadian Dollar / Japanese Yen", "Crosses", "CADJPY=X", "OANDA:CADJPY", "pips", 3, 0.01),
    ("NQ", "Nasdaq 100", "Indices", "NQ=F", "CME_MINI:NQ1!", "handles", 2, 1),
    ("ES", "S&P 500", "Indices", "ES=F", "CME_MINI:ES1!", "handles", 2, 1),
    ("YM", "Dow Jones", "Indices", "YM=F", "CBOT_MINI:YM1!", "handles", 0, 1),
    ("RTY", "Russell 2000", "Indices", "RTY=F", "CME_MINI:RTY1!", "handles", 1, 1),
    # Yahoo has the DAX index, not the future. Test only.
    ("FDAX", "DAX", "Indices", "^GDAXI", "EUREX:FDAX1!", "handles", 1, 1),
    ("GC", "Gold", "Commodities", "GC=F", "COMEX:GC1!", "ticks", 1, 1),
    ("SI", "Silver", "Commodities", "SI=F", "COMEX:SI1!", "ticks", 2, 0.1),
    ("CL", "Crude Oil", "Commodities", "CL=F", "NYMEX:CL1!", "ticks", 2, 0.1),
    ("NG", "Natural Gas", "Commodities", "NG=F", "NYMEX:NG1!", "ticks", 3, 0.01),
    ("BTC", "Bitcoin", "Crypto", "BTC-USD", "BINANCE:BTCUSDT", "dollars", 0, 1),
    ("ETH", "Ethereum", "Crypto", "ETH-USD", "BINANCE:ETHUSDT", "dollars", 1, 1),
    ("SOL", "Solana", "Crypto", "SOL-USD", "BINANCE:SOLUSDT", "dollars", 2, 0.1),
]

# How long one candle lasts. 4H is built from 1H, not fetched.
CANDLE_LENGTH = {
    "15m": pd.Timedelta(minutes=15),
    "1h": pd.Timedelta(hours=1),
    "4h": pd.Timedelta(hours=4),
    "1d": pd.Timedelta(days=1),
}

MAX_TRIES = 5
FIRST_WAIT = 1  # seconds, doubles after each failed try

# Throttled, Yahoo down, connection trouble, or an error page instead of data.
RETRY_ERRORS = (YFRateLimitError, YFDataException, OSError, JSONDecodeError)

# When each market's trading day starts, local time. 4H candles are counted from
# here, the way TradingView does it.
DAY_START = {
    "Forex": ("America/New_York", 17),
    "Crosses": ("America/New_York", 17),
    "Indices": ("America/New_York", 18),
    "Commodities": ("America/New_York", 18),
    "Crypto": ("UTC", 0),
    "FDAX": ("Europe/Berlin", 9),
}

# How far back to ask Yahoo: when nothing is stored yet, and on every run after.
FIRST_FETCH = {"15m": "5d", "1h": "60d", "1d": "1y"}
LATER_FETCH = {"15m": "5d", "1h": "5d", "1d": "1mo"}

# Newest stored candles read back per market and timeframe. Supabase returns
# at most 1000 rows per request, so keep this under 1000.
CANDLES_TO_LOAD = 300

SAVE_CHUNK = 1000  # rows sent to Supabase per request

# Markets in a row that hit an error before the run stops asking Yahoo.
STOP_AFTER_ERRORS = 3

# Candles each side that a swing high or low must beat.
PIVOT_BARS = 2

# Candles averaged to measure how much a market normally moves.
ATR_LENGTH = 14

# The ± for "equal" is this much of the ATR of the level's own timeframe.
TOLERANCE_MULTIPLIER = 0.2

# A level needs this many touches, at least this many candles apart.
MIN_TOUCHES = 2
MIN_BARS_BETWEEN_TOUCHES = 3

# Score out of 100: how much each part counts, and how each part is graded.
SCORE_WEIGHTS = {"touches": 0.35, "tightness": 0.25, "timeframe": 0.20, "rejection": 0.20}
TOUCH_POINTS = {2: 45, 3: 72, 4: 88, 5: 100}  # 5 or more touches is full marks
TIMEFRAME_POINTS = {"15m": 40, "1h": 60, "4h": 80, "1d": 100}
FULL_REJECTION_ATRS = 2.5  # pulling this many ATRs away between touches is full marks

MIN_CANDLES = 50

# How old the newest candle may be while the market is open.
MAX_AGE = {
    "15m": pd.Timedelta(hours=3),
    "1h": pd.Timedelta(hours=4),
    "4h": pd.Timedelta(hours=8),
    "1d": pd.Timedelta(days=2),
}
NIGHT_CLOSE = {"FDAX": pd.Timedelta(hours=16)}  # extra age allowed, shut overnight

# Longest hole allowed between two candles. Holidays need the 3 days.
MAX_GAP = pd.Timedelta(days=3)
MAX_GAP_CRYPTO = pd.Timedelta(hours=6)

# Friday 21:00 to Sunday 23:00 UTC. Crypto never closes.
WEEKEND_START = pd.Timedelta(days=4, hours=21)  # counted from Monday 00:00
WEEKEND_LENGTH = pd.Timedelta(days=2, hours=2)

# Without this, yfinance hides most errors and returns an empty table.
yf.config.debug.hide_exceptions = False


def load_candles(db, symbol, timeframe):
    """Read the newest stored candles from Supabase, in the same shape as fetch_candles."""
    rows = (
        db.table("candles")
        .select("time, open, high, low, close")
        .eq("market", symbol)
        .eq("timeframe", timeframe)
        .order("time", desc=True)
        .limit(CANDLES_TO_LOAD)
        .execute()
        .data
    )
    candles = pd.DataFrame(rows, columns=["time", "open", "high", "low", "close"])
    candles["time"] = pd.to_datetime(candles["time"], utc=True)
    return candles.set_index("time").sort_index().astype(float)


def fetch_candles(ticker, timeframe, period):
    """Get closed candles from Yahoo, oldest first, times in UTC."""
    market = yf.Ticker(ticker)
    candles = market.history(period=period, interval=timeframe, auto_adjust=False)
    # Yahoo sometimes sends a candle with a blank price, for example on holidays.
    candles = candles[["Open", "High", "Low", "Close"]].dropna()
    candles.columns = ["open", "high", "low", "close"]
    candles.index = candles.index.tz_convert("UTC")
    candles.index.name = "time"

    # Yahoo's futures prices run about 10 minutes late, so the clock can't tell us
    # a candle is finished. Yahoo's last trade time can.
    last_trade = pd.Timestamp(
        market.history_metadata["regularMarketTime"], unit="s", tz="UTC"
    )
    closes_at = candles.index + CANDLE_LENGTH[timeframe]
    return candles[closes_at <= last_trade]


def fetch_with_retry(ticker, timeframe, period):
    """Call fetch_candles, trying again only when trying again could help."""
    for attempt in range(1, MAX_TRIES + 1):
        try:
            return fetch_candles(ticker, timeframe, period)
        except RETRY_ERRORS as error:
            response = getattr(error, "response", None)
            status = getattr(response, "status_code", 0)
            our_mistake = 400 <= status < 500 and status != 429
            if our_mistake or attempt == MAX_TRIES:
                raise
            wait = FIRST_WAIT * 2 ** (attempt - 1) + random.uniform(0, 1)
            print(f"{ticker} {timeframe}: {type(error).__name__}, "
                  f"try {attempt} failed, waiting {wait:.1f}s")
            time.sleep(wait)


def build_4h(candles_1h, symbol, group):
    """Make closed 4H candles out of closed 1H candles."""
    if candles_1h.empty:
        return candles_1h
    timezone, first_hour = DAY_START.get(symbol, DAY_START[group])
    local = candles_1h.index.tz_convert(timezone)
    hours_in = (local.hour - first_hour) % 4
    block = candles_1h.index.floor("h") - pd.to_timedelta(hours_in, unit="h")

    candles = candles_1h.groupby(block).agg(
        {"open": "first", "high": "max", "low": "min", "close": "last"}
    )
    candles.index.name = "time"

    # Drop a first or last candle that we only have part of.
    if candles_1h.index[0] > candles.index[0]:
        candles = candles.iloc[1:]
    last_close = candles_1h.index[-1] + CANDLE_LENGTH["1h"]
    if len(candles) and last_close < candles.index[-1] + CANDLE_LENGTH["4h"]:
        candles = candles.iloc[:-1]
    return candles


def time_without_weekends(start, end, group):
    """Time between two moments, leaving out weekends unless it is crypto."""
    total = end - start
    if group == "Crypto":
        return total
    monday = start.normalize() - pd.Timedelta(days=start.dayofweek)
    weekend = monday + WEEKEND_START
    while weekend < end:
        overlap = min(end, weekend + WEEKEND_LENGTH) - max(start, weekend)
        total -= max(overlap, pd.Timedelta(0))
        weekend += pd.Timedelta(days=7)
    return total


def check_candles(candles, timeframe, symbol, group, now):
    """Return what is wrong with the candles, or None if they are fine."""
    if candles.empty:
        return "empty"
    if len(candles) < MIN_CANDLES:
        return f"too short: {len(candles)} candles"

    opens = candles.index
    closes = opens + CANDLE_LENGTH[timeframe]

    age = time_without_weekends(closes[-1], now, group)
    if age > MAX_AGE[timeframe] + NIGHT_CLOSE.get(symbol, pd.Timedelta(0)):
        return f"out of date: newest candle closed {closes[-1]:%Y-%m-%d %H:%M}"

    max_gap = MAX_GAP_CRYPTO if group == "Crypto" else MAX_GAP
    for closed, next_open in zip(closes[:-1], opens[1:]):
        if time_without_weekends(closed, next_open, group) > max_gap:
            return f"gap: nothing from {closed:%Y-%m-%d %H:%M} to {next_open:%Y-%m-%d %H:%M}"
    return None


def find_pivots(candles, bars=PIVOT_BARS):
    """Find swing highs and swing lows. One row per pivot: time, side, price."""
    highs = candles["high"].tolist()
    lows = candles["low"].tolist()
    pivots = []
    for i in range(bars, len(candles) - bars):
        before = slice(i - bars, i)
        after = slice(i + 1, i + bars + 1)
        # Beyond the candles before, level with or beyond the candles after,
        # so a flat top counts once, on its first candle.
        if highs[i] > max(highs[before]) and highs[i] >= max(highs[after]):
            pivots.append({"time": candles.index[i], "side": "high", "price": highs[i]})
        if lows[i] < min(lows[before]) and lows[i] <= min(lows[after]):
            pivots.append({"time": candles.index[i], "side": "low", "price": lows[i]})
    return pd.DataFrame(pivots, columns=["time", "side", "price"])


def compute_atr(candles, length=ATR_LENGTH):
    """Average true range, one value per candle. Wilder's smoothing, like TradingView."""
    highs = candles["high"].tolist()
    lows = candles["low"].tolist()
    closes = candles["close"].tolist()
    atr = []
    total = 0
    for i in range(len(candles)):
        true_range = highs[i] - lows[i]
        if i > 0:
            # A jump from the last close counts as movement too.
            last_close = closes[i - 1]
            true_range = max(true_range, abs(highs[i] - last_close), abs(lows[i] - last_close))
        if i < length:
            total += true_range
            atr.append(total / (i + 1))  # plain average until there are enough candles
        else:
            atr.append((atr[-1] * (length - 1) + true_range) / length)
    return pd.Series(atr, index=candles.index, name="atr", dtype=float)


def round_half_up(number):
    """Round 2.5 to 3, like the saved board does. Python's own round() gives 2."""
    return math.floor(number + 0.5)


def auto_tolerance(atr, unit_size, multiplier=TOLERANCE_MULTIPLIER):
    """Turn a timeframe's ATR into its ±, as a price distance in tidy units."""
    units = multiplier * atr / unit_size
    if units >= 20:
        units = round_half_up(units / 5) * 5
    elif units >= 5:
        units = round_half_up(units)
    else:
        units = max(1, round_half_up(units * 2) / 2)
    return round(units * unit_size, 10)


def group_levels(pivots, candles, tolerance):
    """Group pivots into equal highs and equal lows. Returns a list of levels."""
    position = {time: i for i, time in enumerate(candles.index)}
    room = tolerance * 1.000000001  # so decimal rounding can't split an exact match
    levels = []
    for side, sign in (("high", 1), ("low", -1)):
        # Lows are flipped to negative, so one set of "higher than" rules covers both.
        extremes = [sign * value for value in candles[side].tolist()]
        groups = []
        for pivot in pivots[pivots["side"] == side].itertuples():
            i = position[pivot.time]
            price = sign * pivot.price
            best = None
            for group in groups:
                last = group["touches"][-1]
                top = max(group["top"], price)
                bottom = min(group["bottom"], price)
                if i - last < MIN_BARS_BETWEEN_TOUCHES or top - bottom > room:
                    continue
                if max(extremes[last + 1:i], default=top) > top:
                    continue  # price went beyond the level between the two touches
                if best is None or abs(group["top"] - price) < abs(best["top"] - price):
                    best = group
            if best is None:
                groups.append({"touches": [i], "prices": [price], "top": price, "bottom": price})
            else:
                best["touches"].append(i)
                best["prices"].append(price)
                best["top"] = max(best["top"], price)
                best["bottom"] = min(best["bottom"], price)

        for group in groups:
            if len(group["touches"]) >= MIN_TOUCHES:
                levels.append({
                    "side": side,
                    "price": sign * group["top"],
                    "spread": group["top"] - group["bottom"],
                    "touch_times": [candles.index[i] for i in group["touches"]],
                    "touch_prices": [sign * touch for touch in group["prices"]],
                })
    return levels


def level_state(level, candles, tolerance):
    """Label a level untouched, tapped, swept or broken, from the candles after its last touch."""
    sign = 1 if level["side"] == "high" else -1
    price = sign * level["price"]
    after = candles[candles.index > level["touch_times"][-1]]
    extremes = [sign * value for value in after[level["side"]].tolist()]
    closes = [sign * value for value in after["close"].tolist()]

    state = "untouched"
    moved_away = False
    for extreme, close in zip(extremes, closes):
        if close > price:
            return "broken"  # a candle closed beyond the level
        if extreme > price:
            state = "swept"  # a wick went beyond it and closed back
        elif state == "untouched":
            if extreme < price - tolerance:
                moved_away = True
            elif moved_away:
                state = "tapped"  # price left, then came back within the ± without passing it
    return state


def score_level(level, candles, atr, tolerance, timeframe):
    """Score a level out of 100. Returns the four parts and the total."""
    sign = 1 if level["side"] == "high" else -1
    price = sign * level["price"]
    touches = len(level["touch_times"])
    parts = {
        "touches": TOUCH_POINTS[min(touches, max(TOUCH_POINTS))],
        "tightness": round_half_up(100 * max(0, 1 - level["spread"] / tolerance)),
        "timeframe": TIMEFRAME_POINTS[timeframe],
    }

    # Clear swings: how far price pulled away between touches, counted in ATRs.
    other_side = "low" if level["side"] == "high" else "high"
    far_side = [sign * value for value in candles[other_side].tolist()]
    positions = candles.index.get_indexer(level["touch_times"])
    pulls = []
    for earlier, later in zip(positions, positions[1:]):
        furthest = min(far_side[earlier + 1:later], default=price)
        pulls.append((price - furthest) / atr.iloc[later])
    rejection = sum(pulls) / len(pulls)
    parts["rejection"] = round_half_up(100 * min(1, max(0, rejection) / FULL_REJECTION_ATRS))

    total = sum(parts[name] * weight for name, weight in SCORE_WEIGHTS.items())
    return {**parts, "score": round_half_up(total)}


def save_results(db, results, now):
    """Write markets, candles and each market's status to Supabase. Safe to run twice."""
    columns = ["symbol", "name", "market_group", "yahoo_ticker",
               "tradingview_symbol", "unit", "decimals"]
    markets = [dict(zip(columns, market)) for market in MARKETS]
    db.table("markets").upsert(markets).execute()

    rows = []
    for result in results:
        for timeframe, candles in result["candles"].items():
            table = candles.reset_index()
            table["time"] = [opened.isoformat() for opened in table["time"]]
            table["market"] = result["symbol"]
            table["timeframe"] = timeframe
            rows += table.to_dict("records")

    for start in range(0, len(rows), SAVE_CHUNK):
        db.table("candles").upsert(rows[start:start + SAVE_CHUNK]).execute()

    fresh = [
        {"market": result["symbol"], "last_price": result["last_price"],
         "last_good_update": now.isoformat(), "stale": False}
        for result in results if not result["problem"]
    ]
    # Only the stale flag is sent, so the last good price and time stay as they were.
    stale = [{"market": result["symbol"], "stale": True}
             for result in results if result["problem"]]
    for status_rows in (fresh, stale):
        if status_rows:
            db.table("market_status").upsert(status_rows).execute()
    return len(rows)


def log_run(db, started, worked, failed):
    """Record one run in the runs table and print a summary. failed maps symbol to reason."""
    finished = pd.Timestamp.now("UTC")
    if not worked:
        status = "failed"
    elif failed:
        status = "partial"
    else:
        status = "ok"

    db.table("runs").insert({
        "started": started.isoformat(),
        "finished": finished.isoformat(),
        "status": status,
        "markets_worked": worked,
        "markets_failed": list(failed),
    }).execute()

    seconds = (finished - started).total_seconds()
    print(f"run {status}: {len(worked)} worked, {len(failed)} failed, {seconds:.0f}s")
    for symbol, reason in failed.items():
        print(f"  {symbol}: {reason}")
    return status


def scan_market(db, market, now):
    """Collect one market's new candles. A failure is returned as text, never raised."""
    symbol, _, group, ticker = market[:4]
    result = {"symbol": symbol, "candles": {}, "problem": None,
              "errored": False, "last_price": None}
    try:
        for timeframe in ("15m", "1h", "4h", "1d"):
            stored = load_candles(db, symbol, timeframe)
            new = stored[:0]
            if timeframe == "4h":
                new = build_4h(candles_1h, symbol, group)
            elif stored.empty:
                new = fetch_with_retry(ticker, timeframe, FIRST_FETCH[timeframe])
            else:
                last_close = stored.index[-1] + CANDLE_LENGTH[timeframe]
                waited = time_without_weekends(last_close, now, group)
                if waited >= CANDLE_LENGTH[timeframe]:  # else too soon for a new candle
                    new = fetch_with_retry(ticker, timeframe, LATER_FETCH[timeframe])
            if not stored.empty:
                new = new[new.index > stored.index[-1]]

            candles = pd.concat([stored, new])
            if timeframe == "1h":
                candles_1h = candles
            result["candles"][timeframe] = new
            if timeframe == "15m" and not candles.empty:
                result["last_price"] = float(candles["close"].iloc[-1])

            problem = check_candles(candles, timeframe, symbol, group, now)
            if problem and not result["problem"]:
                result["problem"] = f"{timeframe} {problem}"
    except Exception as error:
        result["problem"] = f"{type(error).__name__}: {error}"
        result["errored"] = True
    return result


def main():
    """One full run: scan every market, save, log."""
    load_dotenv()
    db = create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_SECRET_KEY"])
    started = pd.Timestamp.now("UTC")

    results = []
    errors_in_a_row = 0
    for market in MARKETS:
        if errors_in_a_row == STOP_AFTER_ERRORS:
            results.append({"symbol": market[0], "candles": {},
                            "problem": "not scanned, run stopped early"})
            continue
        result = scan_market(db, market, started)
        errors_in_a_row = errors_in_a_row + 1 if result["errored"] else 0
        results.append(result)

    try:
        saved = save_results(db, results, started)
        print(f"saved {saved} new candles")
    except Exception as error:
        for result in results:
            result["problem"] = f"not saved, {type(error).__name__}: {error}"

    worked = [result["symbol"] for result in results if not result["problem"]]
    failed = {result["symbol"]: result["problem"] for result in results if result["problem"]}
    if log_run(db, started, worked, failed) == "failed":
        sys.exit(1)


if __name__ == "__main__":
    main()
