import pytest

import emails
from emails import (build_email, format_away, format_price, load_addresses, load_picks, pick_levels,
                    queue_emails, rank_levels, read_all, send_email, send_waiting)

NQ = {"symbol": "NQ", "unit": "handles", "decimals": 2, "unit_size": 1}
EURUSD = {"symbol": "EURUSD", "unit": "pips", "decimals": 5, "unit_size": 0.0001}
BTC = {"symbol": "BTC", "unit": "dollars", "decimals": 0, "unit_size": 1}
MARKETS = {"NQ": NQ, "EURUSD": EURUSD, "BTC": BTC}
STATUS = {
    "NQ": {"last_price": 21000.0, "atr_1h": 50.0},
    "EURUSD": {"last_price": 1.08, "atr_1h": 0.001},
    "BTC": {"last_price": 70000.0, "atr_1h": 400.0},
}
DAY = "2026-12-31"


def level(market, score, price, timeframe="1h", side="high", state="untouched"):
    return {"market": market, "timeframe": timeframe, "side": side,
            "price": price, "state": state, "score": score}


def test_higher_score_ranks_first():
    ranked = rank_levels([level("NQ", 60, 21100), level("NQ", 80, 21900)], STATUS)
    assert [row["score"] for row in ranked] == [80, 60]


def test_a_tie_goes_to_the_level_nearer_to_price():
    far, near = level("NQ", 70, 22000), level("NQ", 70, 21050)
    assert rank_levels([far, near], STATUS) == [near, far]


def test_a_tie_is_measured_in_each_markets_own_atr():
    # NQ is 100 handles away = 2 ATRs. BTC is 400 dollars away = 1 ATR, so BTC is nearer.
    nq, btc = level("NQ", 70, 21100), level("BTC", 70, 70400)
    assert rank_levels([nq, btc], STATUS) == [btc, nq]


def test_a_tie_keeps_its_order_when_a_market_has_no_atr():
    first, second = level("SOL", 70, 150), level("SOL", 70, 190)
    assert rank_levels([first, second], {"SOL": {"last_price": 160, "atr_1h": None}}) == [first, second]


def test_each_picked_market_gives_its_top_two_levels():
    ranked = [level("NQ", 90, 1), level("BTC", 85, 2), level("NQ", 80, 3), level("NQ", 70, 4),
              level("EURUSD", 60, 5)]
    picked = pick_levels(ranked, ["EURUSD", "NQ"], MARKETS)
    assert [(row["market"], row["score"]) for row in picked] == [("EURUSD", 60), ("NQ", 90), ("NQ", 80)]


def test_a_picked_market_with_no_levels_gives_nothing():
    assert pick_levels([level("NQ", 90, 1)], ["BTC"], MARKETS) == []


def test_the_same_price_on_two_timeframes_counts_once():
    ranked = [level("BTC", 68, 47649.2, "15m", "low"), level("BTC", 63, 47649.4, "1h", "low"),
              level("BTC", 60, 47649.2, "1h", "high"), level("BTC", 50, 52000, "1d", "low")]
    picked = pick_levels(ranked, ["BTC"], MARKETS)
    assert [(row["timeframe"], row["side"]) for row in picked] == [("15m", "low"), ("1h", "high")]


def test_price_uses_the_markets_decimals():
    assert format_price(21195.75, 2) == "21,195.75"
    assert format_price(1.055014, 5) == "1.05501"
    assert format_price(70028.4, 0) == "70,028"


def test_away_is_written_in_the_markets_unit():
    assert format_away(0.00125, EURUSD) == "+12.5 pips"
    assert format_away(-2195.25, NQ) == "−2,195 handles"
    assert format_away(-24314, BTC) == "−$24,314"
    assert format_away(77.94, BTC) == "+$77.9"


def test_the_subject_names_four_markets_then_counts_the_rest():
    subject, _, _ = build_email(["NQ", "BTC"], [], MARKETS, STATUS, "https://site")
    assert subject == "Cleanest levels today: NQ, BTC"
    subject, _, _ = build_email(["A", "B", "C", "D", "E", "F"], [], MARKETS, STATUS, "https://site")
    assert subject == "Cleanest levels today: A, B, C, D and 2 more"


def test_the_email_lists_each_level_and_links_back():
    rows = [level("NQ", 83, 18654.75, "1w", "low"), level("EURUSD", 77, 1.10082, "1d", "high", "tapped")]
    _, html_body, text_body = build_email(["NQ", "EURUSD"], rows, MARKETS, STATUS, "https://site")
    assert "NQ 1W EQL 18,654.75  −2,345 handles  score 83" in text_body
    assert "EURUSD 1D EQH 1.10082  +208 pips  score 77 (tapped)" in text_body
    assert "https://site/board?emails" in text_body
    for piece in ["18,654.75", "1.10082", "EQL", "EQH", "(tapped)", 'href="https://site/board"',
                  'href="https://site/board?emails"']:
        assert piece in html_body


class FakeReply:
    def __init__(self, status_code, text=""):
        self.status_code, self.text, self.ok = status_code, text, status_code < 400


def test_send_email_posts_to_resend_with_the_key(monkeypatch):
    posted = {}

    def fake_post(url, **parts):
        posted.update(url=url, **parts)
        return FakeReply(200)

    monkeypatch.setattr(emails.requests, "post", fake_post)
    send_email("re_key", "BS <a@b.c>", "you@x.y", "Subject", "<p>hi</p>", "hi", key="daily/u1/2026-12-31")
    assert posted["url"] == "https://api.resend.com/emails"
    assert posted["headers"] == {"Authorization": "Bearer re_key", "Idempotency-Key": "daily/u1/2026-12-31"}
    assert posted["json"] == {"from": "BS <a@b.c>", "to": ["you@x.y"], "subject": "Subject",
                              "html": "<p>hi</p>", "text": "hi"}


def test_send_email_raises_when_resend_refuses(monkeypatch):
    monkeypatch.setattr(emails.requests, "post", lambda url, **parts: FakeReply(422, "domain not verified"))
    with pytest.raises(RuntimeError, match="422: domain not verified"):
        send_email("re_key", "a", "b", "c", "d", "e", key="k")


class FakeQuery:
    def __init__(self, db, name):
        self.db, self.name, self.where, self.values = db, name, {}, None

    def select(self, columns):
        return self

    def update(self, values):
        self.values = values
        return self

    def upsert(self, rows, **options):
        self.db.upserts.append({"table": self.name, "rows": rows, **options})
        return self

    def eq(self, column, value):
        self.where[column] = value
        return self

    def order(self, column):
        self.sort = [*getattr(self, "sort", []), column]
        return self

    def range(self, first, last):
        self.span = (first, last)
        return self

    def execute(self):
        rows = self.db.rows.get(self.name, [])
        matching = [row for row in rows if all(row[column] == value for column, value in self.where.items())]
        if self.values:
            for row in matching:
                row.update(self.values)
        if hasattr(self, "sort"):
            matching = sorted(matching, key=lambda row: [row[column] for column in self.sort])
        if hasattr(self, "span"):
            matching = matching[self.span[0]:self.span[1] + 1]
        self.data = [dict(row) for row in matching]
        return self


class FakeDb:
    """Stands in for Supabase. Holds rows in memory and records every upsert."""

    def __init__(self, emails_rows=(), **tables):
        self.rows = {"emails": [dict(row) for row in emails_rows], **tables}
        self.upserts = []

    def table(self, name):
        return FakeQuery(self, name)


def waiting(row_id, user_id, tries=0, status="waiting", day=DAY):
    return {"id": row_id, "user_id": user_id, "day": day, "status": status, "tries": tries,
            "sent": None, "error": None}


READY = {"u1": ("one@x.y", "S", "<p>h</p>", "t"), "u2": ("two@x.y", "S", "<p>h</p>", "t")}


def fake_sender(monkeypatch, fail_for=()):
    calls = []

    def fake_send(api_key, sender, to, subject, html_body, text_body, key):
        calls.append({"to": to, "key": key})
        if to in fail_for:
            raise RuntimeError("Resend said 500: down")

    monkeypatch.setattr(emails, "send_email", fake_send)
    return calls


def run(db, ready=READY):
    return send_waiting(db, ready, DAY, "re_key", "BS <a@b.c>", pause=0)


def test_read_all_joins_the_pages(monkeypatch):
    monkeypatch.setattr(emails, "PAGE", 2)
    db = FakeDb(users=[{"id": name, "email": None} for name in "edcba"])
    assert [row["id"] for row in read_all(db, "users", "id, email", ["id"])] == list("abcde")


def test_picks_are_grouped_by_user_in_the_markets_order():
    db = FakeDb(email_markets=[{"user_id": "u1", "market": "NQ"}, {"user_id": "u2", "market": "BTC"},
                               {"user_id": "u1", "market": "EURUSD"}])
    assert load_picks(db, ["EURUSD", "NQ", "BTC"]) == {"u1": ["EURUSD", "NQ"], "u2": ["BTC"]}


def test_a_user_without_an_address_is_left_out():
    db = FakeDb(users=[{"id": "u1", "email": "one@x.y"}, {"id": "u2", "email": None}])
    assert load_addresses(db) == {"u1": "one@x.y"}


def test_queue_adds_one_row_per_user_and_skips_rows_already_there():
    db = FakeDb()
    queue_emails(db, ["u1", "u2"], DAY)
    assert db.upserts == [{"table": "emails", "on_conflict": "user_id,day", "ignore_duplicates": True,
                           "rows": [{"user_id": "u1", "day": DAY}, {"user_id": "u2", "day": DAY}]}]


def test_queue_asks_nothing_when_nobody_is_due():
    db = FakeDb()
    queue_emails(db, [], DAY)
    assert db.upserts == []


def test_a_waiting_email_is_sent_and_marked_sent(monkeypatch):
    calls = fake_sender(monkeypatch)
    db = FakeDb([waiting(1, "u1")])
    assert run(db) == (1, 0)
    assert calls == [{"to": "one@x.y", "key": "daily/u1/2026-12-31"}]
    assert db.rows["emails"][0]["status"] == "sent"
    assert db.rows["emails"][0]["sent"] is not None


def test_a_second_run_sends_nothing_again(monkeypatch):
    calls = fake_sender(monkeypatch)
    db = FakeDb([waiting(1, "u1"), waiting(2, "u2")])
    run(db)
    assert run(db) == (0, 0)
    assert len(calls) == 2


def test_a_failed_send_stays_waiting_and_counts_a_try(monkeypatch):
    fake_sender(monkeypatch, fail_for=["one@x.y"])
    db = FakeDb([waiting(1, "u1"), waiting(2, "u2")])
    assert run(db) == (1, 1)
    first, second = db.rows["emails"]
    assert (first["status"], first["tries"], first["error"]) == ("waiting", 1, "Resend said 500: down")
    assert second["status"] == "sent"


def test_the_third_failed_try_gives_up(monkeypatch):
    fake_sender(monkeypatch, fail_for=["one@x.y"])
    db = FakeDb([waiting(1, "u1", tries=2)])
    run(db)
    assert (db.rows["emails"][0]["status"], db.rows["emails"][0]["tries"]) == ("failed", 3)
    assert run(db) == (0, 0)


def test_another_days_rows_are_left_alone(monkeypatch):
    calls = fake_sender(monkeypatch)
    db = FakeDb([waiting(1, "u1", day="2026-12-30")])
    assert run(db) == (0, 0)
    assert calls == []


def test_a_user_with_nothing_to_send_is_skipped(monkeypatch):
    calls = fake_sender(monkeypatch)
    db = FakeDb([waiting(1, "u3")])
    assert run(db) == (0, 0)
    assert calls == []


def test_sending_stops_at_the_daily_limit(monkeypatch):
    calls = fake_sender(monkeypatch)
    monkeypatch.setattr(emails, "DAILY_LIMIT", 2)
    db = FakeDb([waiting(1, "u0", status="sent"), waiting(2, "u1"), waiting(3, "u2")])
    assert run(db) == (1, 0)
    assert [call["to"] for call in calls] == ["one@x.y"]
