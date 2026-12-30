import pandas as pd

from scan import MARKETS, save_results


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
    return {"symbol": symbol, "candles": {}, "levels": levels, "problem": None, "last_price": 1.0}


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
