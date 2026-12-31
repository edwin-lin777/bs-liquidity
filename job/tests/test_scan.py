import pandas as pd
import pytest
from yfinance.exceptions import YFPricesMissingError, YFRateLimitError

import scan
from scan import MARKETS, build_1w, save_results


class FakeTable:
    def __init__(self, name, log):
        self.name, self.log = name, log

    def upsert(self, rows):
        self.log.append({"table": self.name, "do": "upsert", "rows": rows})
        return self

    def update(self, values):
        self.call = {"table": self.name, "do": "update", "values": values, "where": {}}
        self.log.append(self.call)
        return self

    def in_(self, column, values):
        self.call["where"][column] = ("in", values)
        return self

    def lt(self, column, value):
        self.call["where"][column] = ("lt", value)
        return self

    def execute(self):
        return self


class FakeDb:
    """Stands in for Supabase and records what save_results asks it to do."""

    def __init__(self):
        self.log = []

    def table(self, name):
        return FakeTable(name, self.log)

    def calls(self, table, do):
        return [call for call in self.log if call["table"] == table and call["do"] == do]


NOW = pd.Timestamp("2026-12-28 09:00", tz="UTC")
LEVEL = {"timeframe": "1h", "side": "high", "first_touch": "2026-12-20T10:00:00+00:00", "price": 20}


def save(results):
    db = FakeDb()
    save_results(db, results, NOW)
    return db


def good(symbol, levels):
    return {"symbol": symbol, "candles": {}, "levels": levels, "problem": None,
            "last_price": 1.0, "atr_1h": 12.5}


def bad(symbol, levels):
    return {"symbol": symbol, "candles": {}, "levels": levels, "problem": "1h out of date"}


def test_levels_of_a_good_market_are_saved():
    db = save([good("NQ", [LEVEL])])
    rows = db.calls("levels", "upsert")[0]["rows"]
    assert rows == [{**LEVEL, "market": "NQ", "active": True, "updated": NOW.isoformat()}]


def test_levels_of_a_failed_market_are_left_alone():
    db = save([good("NQ", [LEVEL]), bad("ES", [LEVEL])])
    saved = [row["market"] for call in db.calls("levels", "upsert") for row in call["rows"]]
    assert saved == ["NQ"]
    switch_off = db.calls("levels", "update")[0]
    assert switch_off["values"] == {"active": False}
    assert switch_off["where"] == {"market": ("in", ["NQ"]), "updated": ("lt", NOW.isoformat())}


def test_nothing_is_switched_off_when_every_market_failed():
    db = save([bad("NQ", [LEVEL])])
    assert db.calls("levels", "upsert") == []
    assert db.calls("levels", "update") == []


def test_markets_are_saved_with_their_unit_size():
    db = save([good("NQ", [])])
    rows = db.calls("markets", "upsert")[0]["rows"]
    assert len(rows) == len(MARKETS)
    nq = next(row for row in rows if row["symbol"] == "NQ")
    assert nq["unit_size"] == 1
    assert next(row for row in rows if row["symbol"] == "EURUSD")["unit_size"] == 0.0001


def test_a_good_market_saves_its_price_and_1h_atr():
    db = save([good("NQ", [])])
    rows = db.calls("market_status", "upsert")[0]["rows"]
    assert rows == [{"market": "NQ", "last_price": 1.0, "atr_1h": 12.5,
                     "last_good_update": NOW.isoformat(), "stale": False}]


def test_a_failed_market_only_gets_the_stale_flag():
    # Nothing else is sent, so its last good price, ATR and time stay as they were.
    db = save([bad("ES", [])])
    rows = db.calls("market_status", "upsert")[0]["rows"]
    assert rows == [{"market": "ES", "stale": True}]


# ---------- build_1w ----------

def daily(first_day, count, stamp="00:00", skip=()):
    """Daily candles from first_day on. Candle n has high 10 + n, low 5 - n, open n, close n + 0.5."""
    days = [day for day in pd.date_range(first_day, periods=count, freq="D") if str(day.date()) not in skip]
    times = pd.DatetimeIndex([pd.Timestamp(f"{day.date()} {stamp}", tz="UTC") for day in days], name="time")
    n = range(len(days))
    return pd.DataFrame({"open": [float(i) for i in n], "high": [10.0 + i for i in n],
                         "low": [5.0 - i for i in n], "close": [i + 0.5 for i in n]}, index=times)


MONDAY = "2026-12-07"  # a Monday


def weekdays(first_day, weeks):
    weekend = [str(day.date()) for day in pd.date_range(first_day, periods=7 * weeks, freq="D") if day.dayofweek > 4]
    return daily(first_day, 7 * weeks - 2, skip=weekend)


def test_five_days_make_one_week():
    week = build_1w(weekdays(MONDAY, 1), "Forex")
    assert len(week) == 1
    assert week.index[0] == pd.Timestamp(MONDAY, tz="UTC")
    row = week.iloc[0]
    assert (row["open"], row["high"], row["low"], row["close"]) == (0.0, 14.0, 1.0, 4.5)


def test_a_week_still_running_is_left_out():
    candles = weekdays(MONDAY, 2).iloc[:8]  # one full week, then Monday to Wednesday
    week = build_1w(candles, "Forex")
    assert list(week.index) == [pd.Timestamp(MONDAY, tz="UTC")]


def test_a_first_week_we_only_have_part_of_is_left_out():
    candles = weekdays(MONDAY, 2).iloc[2:]  # starts on a Wednesday
    week = build_1w(candles, "Forex")
    assert list(week.index) == [pd.Timestamp("2026-12-14", tz="UTC")]


def test_crypto_weeks_run_to_sunday():
    assert len(build_1w(daily(MONDAY, 5), "Crypto")) == 0
    week = build_1w(daily(MONDAY, 7), "Crypto")
    assert len(week) == 1
    assert week.iloc[0]["close"] == 6.5


def test_a_day_stamped_late_the_evening_before_lands_in_the_right_week():
    # In summer Yahoo stamps Monday's forex candle at Sunday 23:00 UTC.
    candles = daily("2026-07-05", 5, stamp="23:00")  # Sunday 23:00 to Thursday 23:00
    week = build_1w(candles, "Forex")
    assert list(week.index) == [pd.Timestamp("2026-07-06", tz="UTC")]
    assert week.iloc[0]["open"] == 0.0


def test_a_week_with_a_holiday_friday_closes_when_the_next_week_starts():
    candles = weekdays(MONDAY, 2).iloc[:6].drop(pd.Timestamp("2026-12-11", tz="UTC"))  # no Friday, then Monday
    week = build_1w(candles, "Forex")
    assert list(week.index) == [pd.Timestamp(MONDAY, tz="UTC")]
    assert week.iloc[0]["close"] == 3.5


def test_no_daily_candles_gives_no_weeks():
    assert build_1w(daily(MONDAY, 0), "Forex").empty


# ---------- fetching from Yahoo, with Yahoo faked ----------

def candle_table(times, price=10.0):
    index = pd.DatetimeIndex(times, tz="UTC", name="time")
    return pd.DataFrame({"open": price, "high": price, "low": price, "close": price}, index=index)


def test_fetch_candles_keeps_only_closed_candles_and_makes_one_request(monkeypatch):
    requests = []

    class FakeTicker:
        def __init__(self, ticker):
            self._price_history = type("Reply", (), {})()

        def history(self, period, interval, auto_adjust):
            requests.append((period, interval))
            table = candle_table(["2026-12-28 09:00", "2026-12-28 09:15", "2026-12-28 09:30"])
            table.columns = ["Open", "High", "Low", "Close"]
            # Last trade at 09:32: the 09:30 candle is still open.
            last_trade = pd.Timestamp("2026-12-28 09:32", tz="UTC").timestamp()
            self._price_history._history_metadata = {"regularMarketTime": last_trade}
            return table

        @property
        def history_metadata(self):
            raise AssertionError("this would make a second request to Yahoo")

    monkeypatch.setattr(scan.yf, "Ticker", FakeTicker)
    candles = scan.fetch_candles("NQ=F", "15m", "5d")
    assert [f"{time:%H:%M}" for time in candles.index] == ["09:00", "09:15"]
    assert list(candles.columns) == ["open", "high", "low", "close"]
    assert requests == [("5d", "15m")]


def fake_yahoo(monkeypatch, answer):
    """Replace fetch_candles with answer(period). Returns the list of periods asked for."""
    asked = []

    def fetch(ticker, timeframe, period):
        asked.append(period)
        return answer(period)

    monkeypatch.setattr(scan, "fetch_candles", fetch)
    monkeypatch.setattr(scan.time, "sleep", lambda seconds: None)
    return asked


def no_data(period):
    raise YFPricesMissingError("NQ=F", f"(period={period})")


def test_an_empty_short_window_is_asked_again_as_a_longer_one(monkeypatch):
    good = candle_table(["2026-12-28 09:00"])
    asked = fake_yahoo(monkeypatch, lambda period: no_data(period) if period == "5d" else good)
    assert scan.fetch_with_retry("NQ=F", "15m", "5d") is good
    assert asked == ["5d", "1mo"]


def test_a_market_with_no_data_at_all_fails_after_the_one_longer_try(monkeypatch):
    asked = fake_yahoo(monkeypatch, no_data)
    with pytest.raises(YFPricesMissingError):
        scan.fetch_with_retry("NOPE=X", "15m", "5d")
    assert asked == ["5d", "1mo"]


def test_daily_candles_have_no_longer_window_to_fall_back_to(monkeypatch):
    asked = fake_yahoo(monkeypatch, no_data)
    with pytest.raises(YFPricesMissingError):
        scan.fetch_with_retry("NQ=F", "1d", "1mo")
    assert asked == ["1mo"]


def empty_store(monkeypatch):
    nothing = candle_table([])
    monkeypatch.setattr(scan, "load_candles", lambda db, symbol, timeframe: nothing)


def test_no_data_from_yahoo_does_not_count_as_blocked(monkeypatch):
    empty_store(monkeypatch)
    fake_yahoo(monkeypatch, no_data)
    result = scan.scan_market(None, MARKETS[0], NOW)
    assert "YFPricesMissingError" in result["problem"]
    assert result["blocked"] is False


def test_being_refused_by_yahoo_counts_as_blocked(monkeypatch):
    def refused(period):
        raise YFRateLimitError()

    empty_store(monkeypatch)
    fake_yahoo(monkeypatch, refused)
    result = scan.scan_market(None, MARKETS[0], NOW)
    assert "YFRateLimitError" in result["problem"]
    assert result["blocked"] is True


# ---------- main, with everything around it faked ----------

def run_main(monkeypatch, scanner):
    """Run main() with a fake scan_market. Returns (markets scanned, worked, failed, exit code)."""
    scanned, logged = [], {}

    def fake_scan(db, market, now):
        scanned.append(market[0])
        return scanner(market[0], len(scanned))

    def fake_log(db, started, worked, failed):
        logged.update(worked=worked, failed=failed)
        return "failed" if not worked else "partial" if failed else "ok"

    monkeypatch.setenv("SUPABASE_URL", "x")
    monkeypatch.setenv("SUPABASE_SECRET_KEY", "x")
    monkeypatch.setattr(scan, "load_dotenv", lambda: None)
    monkeypatch.setattr(scan, "create_client", lambda url, key: None)
    monkeypatch.setattr(scan, "scan_market", fake_scan)
    monkeypatch.setattr(scan, "save_results", lambda db, results, now: 0)
    monkeypatch.setattr(scan, "log_run", fake_log)
    code = 0
    try:
        scan.main()
    except SystemExit as stop:
        code = stop.code
    return scanned, logged["worked"], logged["failed"], code


def result_for(symbol, problem=None, blocked=False):
    return {"symbol": symbol, "candles": {}, "levels": [], "problem": problem,
            "blocked": blocked, "last_price": 1.0, "atr_1h": 1.0}


def test_three_blocked_markets_in_a_row_stop_the_run(monkeypatch):
    scanned, worked, failed, code = run_main(
        monkeypatch, lambda symbol, n: result_for(symbol, "YFRateLimitError", blocked=True))
    assert len(scanned) == 3
    assert worked == [] and len(failed) == len(MARKETS)
    assert sum(reason == "not scanned, run stopped early" for reason in failed.values()) == len(MARKETS) - 3
    assert code == 1


def test_markets_with_no_data_do_not_stop_the_run(monkeypatch):
    # What happened on 2026-12-30: the futures had no data, and crypto after them must still run.
    futures = {"NQ", "ES", "YM", "RTY", "GC", "SI", "CL", "NG"}

    def scanner(symbol, n):
        return result_for(symbol, "YFPricesMissingError: no data" if symbol in futures else None)

    scanned, worked, failed, code = run_main(monkeypatch, scanner)
    assert len(scanned) == len(MARKETS)
    assert set(failed) == futures
    assert {"BTC", "ETH", "SOL"} <= set(worked)
    assert code == 0
