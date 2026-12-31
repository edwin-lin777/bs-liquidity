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
from yfinance.exceptions import YFDataException, YFPricesMissingError, YFRateLimitError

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

# How long one candle lasts. 4H is built from 1H and 1W from 1D, not fetched.
CANDLE_LENGTH = {
    "15m": pd.Timedelta(minutes=15),
    "1h": pd.Timedelta(hours=1),
    "4h": pd.Timedelta(hours=4),
    "1d": pd.Timedelta(days=1),
    "1w": pd.Timedelta(days=7),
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

# Yahoo sometimes has nothing for a short window and answers a longer one.
# On 2026-12-30 every futures market did this. Asked once, when the first try is empty.
LONGER_FETCH = {"15m": "1mo", "1h": "1mo"}

# Daily history fetched once per market to build its first weekly candles.
WEEKLY_HISTORY = "5y"

# Newest stored candles read back per market and timeframe, and the candles the
# maths looks at. Supabase returns at most 1000 rows per request, so keep it under 1000.
CANDLES_TO_LOAD = 300

SAVE_CHUNK = 1000  # rows sent to Supabase per request

# Markets in a row that Yahoo refused, after all retries, before the run stops asking.
STOP_AFTER_BLOCKED = 3

# Candles each side that a swing high or low must beat.
PIVOT_BARS = 2

# Candles averaged to measure how much a market normally moves.
ATR_LENGTH = 14

# The ± for "equal" is this much of the ATR of the level's own timeframe.
TOLERANCE_MULTIPLIER = 0.2

# A level needs this many touches. Swings fewer than this many candles apart
# are one touch, not two. 4 means at least 3 candles in between.
MIN_TOUCHES = 2
MIN_BARS_BETWEEN_TOUCHES = 4

# Score out of 100: how much each part counts, in percent, and how each part is graded.
# Whole percentages keep the sum exact. 0.15 x 70 is not quite 10.5 to a computer.
SCORE_WEIGHTS = {"touches": 30, "tightness": 15, "timeframe": 20, "rejection": 35}
TOUCH_POINTS = {2: 45, 3: 72, 4: 88, 5: 100}  # 5 or more touches is full marks
TIMEFRAME_POINTS = {"15m": 20, "1h": 40, "4h": 60, "1d": 80, "1w": 100}  # higher counts more
# Clear swings is half how far price pulled away between touches, and half how long
# it stayed away. Each half gets full marks at these numbers.
FULL_REJECTION_ATRS = 6
FULL_GAP_CANDLES = 30

MIN_CANDLES = 50

# How old the newest candle may be while the market is open.
MAX_AGE = {
    "15m": pd.Timedelta(hours=3),
    "1h": pd.Timedelta(hours=4),
    "4h": pd.Timedelta(hours=8),
    "1d": pd.Timedelta(days=2),
    "1w": pd.Timedelta(days=10),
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
    # The reply already holds it. yfinance's public history_metadata would make a
    # second request to Yahoo for daily candles, so this reads the first reply.
    reply = market._price_history._history_metadata
    last_trade = pd.Timestamp(reply["regularMarketTime"], unit="s", tz="UTC")
    closes_at = candles.index + CANDLE_LENGTH[timeframe]
    return candles[closes_at <= last_trade]


def fetch_with_retry(ticker, timeframe, period):
    """Call fetch_candles, trying again only when trying again could help."""
    for attempt in range(1, MAX_TRIES + 1):
        try:
            return fetch_candles(ticker, timeframe, period)
        except YFPricesMissingError:
            longer = LONGER_FETCH.get(timeframe)
            if longer is None or longer == period:
                raise
            print(f"{ticker} {timeframe}: nothing for {period}, asking for {longer}")
            period = longer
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


def build_1w(candles_1d, group):
    """Make closed weekly candles out of closed daily candles. Weeks start on Monday."""
    if candles_1d.empty:
        return candles_1d
    # Yahoo stamps a day at local midnight, which can be late evening UTC the day before.
    days = (candles_1d.index + pd.Timedelta(hours=12)).normalize()
    week = days - pd.to_timedelta(days.dayofweek, unit="D")

    candles = candles_1d.groupby(week).agg(
        {"open": "first", "high": "max", "low": "min", "close": "last"}
    )
    candles.index.name = "time"

    # Drop a first or last week that we only have part of.
    last_trading_day = 6 if group == "Crypto" else 4  # Sunday, or Friday
    if days[0].dayofweek != 0:
        candles = candles.iloc[1:]
    if len(candles) and days[-1].dayofweek < last_trading_day:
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
                if top - bottom > room:
                    continue
                if max(extremes[last + 1:i], default=top) > top:
                    continue  # price went beyond the level between the two touches
                if best is None or abs(group["top"] - price) < abs(best["top"] - price):
                    best = group
            if best is None:
                groups.append({"touches": [i], "prices": [price], "top": price, "bottom": price})
                continue
            if i - best["touches"][-1] < MIN_BARS_BETWEEN_TOUCHES:
                # Too soon to be a new touch: it is the same swing. Keep the further one.
                if price > best["prices"][-1]:
                    best["touches"][-1] = i
                    best["prices"][-1] = price
            else:
                best["touches"].append(i)
                best["prices"].append(price)
            best["top"] = max(best["prices"])
            best["bottom"] = min(best["prices"])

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

    # Clear swings: how far price pulled away between touches, counted in ATRs,
    # and how many candles sat between them. A bigger, slower swing scores higher.
    other_side = "low" if level["side"] == "high" else "high"
    far_side = [sign * value for value in candles[other_side].tolist()]
    positions = candles.index.get_indexer(level["touch_times"])
    pulls, gaps = [], []
    for earlier, later in zip(positions, positions[1:]):
        furthest = min(far_side[earlier + 1:later], default=price)
        pulls.append((price - furthest) / atr.iloc[later])
        gaps.append(later - earlier)
    depth = min(1, max(0, sum(pulls) / len(pulls)) / FULL_REJECTION_ATRS)
    spacing = min(1, sum(gaps) / len(gaps) / FULL_GAP_CANDLES)
    parts["rejection"] = round_half_up(100 * (depth + spacing) / 2)

    total = sum(parts[name] * weight for name, weight in SCORE_WEIGHTS.items()) / 100
    return {**parts, "score": round_half_up(total)}


def find_levels(candles, timeframe, unit_size):
    """Run all the maths on one timeframe's candles. One dict per level, ready to save."""
    if candles.empty:
        return []
    atr = compute_atr(candles)
    tolerance = auto_tolerance(atr.iloc[-1], unit_size)
    rows = []
    for level in group_levels(find_pivots(candles), candles, tolerance):
        score = score_level(level, candles, atr, tolerance, timeframe)
        touches = zip(level["touch_times"], level["touch_prices"])
        rows.append({
            "timeframe": timeframe,
            "side": level["side"],
            "first_touch": level["touch_times"][0].isoformat(),
            "last_touch": level["touch_times"][-1].isoformat(),
            "price": level["price"],
            "touches": len(level["touch_times"]),
            "touch_points": [{"time": time.isoformat(), "price": price} for time, price in touches],
            "spread": level["spread"],
            "tolerance": tolerance,
            "state": level_state(level, candles, tolerance),
            "score": score["score"],
            "score_touches": score["touches"],
            "score_tightness": score["tightness"],
            "score_timeframe": score["timeframe"],
            "score_rejection": score["rejection"],
        })
    return rows


def save_results(db, results, now):
    """Write markets, candles, levels and each market's status. Safe to run twice."""
    columns = ["symbol", "name", "market_group", "yahoo_ticker",
               "tradingview_symbol", "unit", "decimals", "unit_size"]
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

    stamp = now.isoformat()
    scanned = [result for result in results if not result["problem"]]
    level_rows = [
        {**level, "market": result["symbol"], "active": True, "updated": stamp}
        for result in scanned for level in result["levels"]
    ]
    for start in range(0, len(level_rows), SAVE_CHUNK):
        db.table("levels").upsert(level_rows[start:start + SAVE_CHUNK]).execute()
    if scanned:
        # A level this run no longer finds comes off the board. Its row stays.
        symbols = [result["symbol"] for result in scanned]
        db.table("levels").update({"active": False}).in_("market", symbols).lt(
            "updated", stamp).execute()

    fresh = [
        {"market": result["symbol"], "last_price": result["last_price"],
         "atr_1h": result["atr_1h"], "last_good_update": stamp, "stale": False}
        for result in scanned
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
    """Collect one market's new candles and its levels. A failure is returned as text."""
    symbol, _, group, ticker = market[:4]
    unit_size = market[7]
    result = {"symbol": symbol, "candles": {}, "levels": [], "problem": None,
              "blocked": False, "last_price": None, "atr_1h": None}
    try:
        for timeframe in ("15m", "1h", "4h", "1d", "1w"):
            stored = load_candles(db, symbol, timeframe)
            new = stored[:0]
            if timeframe == "4h":
                new = build_4h(candles_1h, symbol, group)
            elif timeframe == "1w":
                # The first time, a year of stored daily candles is too short to build from.
                history = candles_1d
                if stored.empty:
                    history = fetch_with_retry(ticker, "1d", WEEKLY_HISTORY)
                new = build_1w(history, group)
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
            if timeframe == "1d":
                candles_1d = candles
            result["candles"][timeframe] = new
            if timeframe == "15m" and not candles.empty:
                result["last_price"] = float(candles["close"].iloc[-1])

            problem = check_candles(candles, timeframe, symbol, group, now)
            if problem and not result["problem"]:
                result["problem"] = f"{timeframe} {problem}"
            if not problem:
                recent = candles.tail(CANDLES_TO_LOAD)
                result["levels"] += find_levels(recent, timeframe, unit_size)
                if timeframe == "1h":
                    # The board uses this to tell which of two levels is nearer to price.
                    result["atr_1h"] = float(compute_atr(recent).iloc[-1])
    except Exception as error:
        result["problem"] = f"{type(error).__name__}: {error}"
        # Only refusals count toward stopping the run. "No data" for one market does not.
        result["blocked"] = isinstance(error, RETRY_ERRORS)
    return result


def main():
    """One full run: scan every market, save, log."""
    load_dotenv()
    db = create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_SECRET_KEY"])
    started = pd.Timestamp.now("UTC")

    results = []
    blocked_in_a_row = 0
    for market in MARKETS:
        if blocked_in_a_row == STOP_AFTER_BLOCKED:
            results.append({"symbol": market[0], "candles": {},
                            "problem": "not scanned, run stopped early"})
            continue
        result = scan_market(db, market, started)
        blocked_in_a_row = blocked_in_a_row + 1 if result["blocked"] else 0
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
