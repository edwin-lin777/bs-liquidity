from datetime import datetime, timedelta, timezone

import pytest

import emails
from emails import (START_SETTINGS, build_email, build_new_email, build_welcome, describe_settings,
                    drop_repeats, filter_levels, format_away, format_price, load_picks, load_settings,
                    load_users, name_markets, new_levels, pick_levels, queue_emails, rank_levels,
                    read_all, send_email, send_new_levels, send_waiting, send_welcomes)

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


NOW = datetime(2026, 12, 31, 12, 0, tzinfo=timezone.utc)


def ago(hours):
    return (NOW - timedelta(hours=hours)).isoformat()


def level(market, score, price, timeframe="1h", side="high", state="untouched", found=None):
    return {"market": market, "timeframe": timeframe, "side": side,
            "price": price, "state": state, "score": score, "found": found or ago(100)}


def chose(**changes):
    return {**START_SETTINGS, **changes}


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


def test_four_markets_are_named_and_the_rest_counted():
    assert name_markets(["NQ"]) == "NQ"
    assert name_markets(["A", "B", "C", "D"]) == "A, B, C, D"
    assert name_markets(["A", "B", "C", "D", "E", "F"]) == "A, B, C, D and 2 more"


def test_only_levels_on_the_chosen_timeframes_and_clean_enough_are_kept():
    levels = [level("NQ", 70, 1, "4h"), level("NQ", 64, 2, "4h"), level("NQ", 90, 3, "15m"),
              level("NQ", 50, 4, "1d")]
    kept = filter_levels(levels, chose(timeframes=["4h", "1d"], clean="super"))
    assert [row["score"] for row in kept] == [70]
    kept = filter_levels(levels, chose(timeframes=["4h", "1d"], clean="decent"))
    assert [row["score"] for row in kept] == [70, 64, 50]


def test_kinda_clean_keeps_every_score():
    assert len(filter_levels([level("NQ", 1, 1), level("NQ", 99, 2)], chose(clean="kinda"))) == 2


def test_a_level_is_new_only_if_found_after_the_last_email_on_a_picked_market():
    levels = [level("NQ", 70, 1, found=ago(1)), level("NQ", 70, 2, found=ago(5)),
              level("BTC", 70, 3, found=ago(1))]
    fresh = new_levels(levels, ["NQ"], NOW - timedelta(hours=3))
    assert [row["price"] for row in fresh] == [1]


def test_repeats_of_one_price_keep_the_first():
    ranked = [level("BTC", 68, 47649.2, "15m", "low"), level("BTC", 63, 47649.4, "1h", "low"),
              level("NQ", 60, 47649, "1h", "low")]
    assert [row["timeframe"] for row in drop_repeats(ranked, MARKETS)] == ["15m", "1h"]
    assert [row["market"] for row in drop_repeats(ranked, MARKETS)] == ["BTC", "NQ"]


def test_choices_are_described_in_plain_words():
    assert describe_settings(START_SETTINGS) == (
        "Once a day you get one email with the 2 cleanest levels on each of them.",
        "Timeframes: 15m, 1H, 4H, 1D, 1W. Decently clean: score 50 and up.")
    assert describe_settings(chose(daily=False, new_levels=True, timeframes=["1d", "4h"], clean="super")) == (
        "You get an email when a new level appears on them.",
        "Timeframes: 4H, 1D. Super clean: score 65 and up.")
    when, which = describe_settings(chose(new_levels=True, clean="kinda"))
    assert when.endswith("each of them, and you get an email when a new level appears on them.")
    assert which.endswith("Kinda clean: every level on the board.")


def test_the_welcome_names_the_picks_the_choices_and_links_back():
    subject, html_body, text_body = build_welcome(["EURUSD", "SI"], START_SETTINGS, "https://site")
    assert subject == "Your emails are on"
    assert "You picked 2 markets: EURUSD, SI." in text_body
    assert "the 2 cleanest levels on each" in text_body
    assert "Decently clean: score 50 and up." in text_body
    assert "https://site/board?emails" in text_body
    for piece in ["You picked 2 markets: EURUSD, SI.", "Timeframes: 15m, 1H, 4H, 1D, 1W.",
                  'href="https://site/board"', 'href="https://site/board?emails"', "only sent once"]:
        assert piece in html_body


def test_the_welcome_says_market_for_one_pick():
    assert "You picked 1 market: NQ." in build_welcome(["NQ"], START_SETTINGS, "https://site")[2]


def test_one_new_level_is_named_in_the_subject():
    subject, html_body, text_body = build_new_email([level("NQ", 71, 21195.75, "4h")], MARKETS, STATUS, "https://site")
    assert subject == "New level: NQ 4H EQH"
    assert "NQ 4H EQH 21,195.75  +196 handles  score 71" in text_body
    assert "21,195.75" in html_body and "asked for new levels" in html_body


def test_several_new_levels_are_counted_and_each_market_named_once():
    rows = [level("NQ", 71, 1), level("BTC", 70, 2), level("NQ", 66, 3)]
    assert build_new_email(rows, MARKETS, STATUS, "https://site")[0] == "3 new levels: NQ, BTC"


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


def person(user_id, email="x", welcomed=None, new_levels_sent=None):
    email = f"{user_id}@x.y" if email == "x" else email
    return {"id": user_id, "email": email, "welcomed": welcomed, "new_levels_sent": new_levels_sent}


def test_a_user_without_an_address_is_left_out():
    db = FakeDb(users=[person("u1"), person("u2", email=None)])
    assert list(load_users(db)) == ["u1"]


def test_settings_are_keyed_by_user():
    row = {"user_id": "u1", **chose(clean="super")}
    assert load_settings(FakeDb(email_settings=[row])) == {"u1": row}


def people(db):
    return load_users(db)


def welcome(db, picks, settings=None):
    return send_welcomes(db, people(db), picks, settings or {}, "https://site", "re_key", "BS <a@b.c>", pause=0)


def test_a_new_user_with_picks_is_welcomed_and_marked(monkeypatch):
    calls = fake_sender(monkeypatch)
    db = FakeDb(users=[person("u1"), person("u2")])
    assert welcome(db, {"u1": ["NQ"]}) == (1, 0)
    assert calls == [{"to": "u1@x.y", "key": "welcome/u1"}]
    first, second = db.rows["users"]
    assert first["welcomed"] is not None
    assert second["welcomed"] is None


def test_two_runs_welcome_a_user_once(monkeypatch):
    calls = fake_sender(monkeypatch)
    db = FakeDb(users=[person("u1")])
    welcome(db, {"u1": ["NQ"]})
    assert welcome(db, {"u1": ["NQ"]}) == (0, 0)
    assert len(calls) == 1


def test_a_user_with_no_address_or_no_picks_is_not_welcomed(monkeypatch):
    calls = fake_sender(monkeypatch)
    db = FakeDb(users=[person("u1"), person("u3", email=None)])
    assert welcome(db, {"u3": ["NQ"], "u1": []}) == (0, 0)
    assert calls == []


def test_a_failed_welcome_is_not_marked_so_the_next_run_tries_again(monkeypatch):
    fake_sender(monkeypatch, fail_for=["u1@x.y"])
    db = FakeDb(users=[person("u1"), person("u2")])
    assert welcome(db, {"u1": ["NQ"], "u2": ["GC"]}) == (1, 1)
    first, second = db.rows["users"]
    assert first["welcomed"] is None
    assert second["welcomed"] is not None


WANTS_NEW = {"u1": chose(daily=False, new_levels=True, clean="kinda")}


def alert(db, levels, picks={"u1": ["NQ"]}, settings=WANTS_NEW, now=NOW):
    return send_new_levels(db, people(db), picks, settings, levels, MARKETS, STATUS, now, "https://site",
                           "re_key", "BS <a@b.c>", pause=0)


def test_the_first_run_only_starts_the_clock(monkeypatch):
    calls = fake_sender(monkeypatch)
    db = FakeDb(users=[person("u1")])
    assert alert(db, [level("NQ", 70, 1, found=ago(1)), level("BTC", 70, 2, found=ago(9))]) == (0, 0)
    assert calls == []
    assert db.rows["users"][0]["new_levels_sent"] == ago(1)


def test_levels_found_since_the_last_email_are_sent_once(monkeypatch):
    calls = fake_sender(monkeypatch)
    db = FakeDb(users=[person("u1", new_levels_sent=ago(3))])
    levels = [level("NQ", 70, 1, found=ago(1)), level("NQ", 60, 2, found=ago(5))]
    assert alert(db, levels) == (1, 0)
    assert calls == [{"to": "u1@x.y", "key": "new/u1/" + ago(1)}]
    assert db.rows["users"][0]["new_levels_sent"] == ago(1)
    assert alert(db, levels) == (0, 0)
    assert len(calls) == 1


def test_a_fast_clock_on_this_computer_does_not_hide_a_level(monkeypatch):
    calls = fake_sender(monkeypatch)
    fast = NOW + timedelta(hours=1)
    db = FakeDb(users=[person("u1", new_levels_sent=ago(3))])
    first = level("NQ", 70, 1, found=ago(0.2))
    assert alert(db, [first], now=fast) == (1, 0)
    assert db.rows["users"][0]["new_levels_sent"] == ago(0.2)
    # A level found a few minutes later is still new on the next run.
    assert alert(db, [first, level("NQ", 70, 2, found=ago(0.1))], now=fast) == (1, 0)
    assert db.rows["users"][0]["new_levels_sent"] == ago(0.1)
    assert len(calls) == 2


def test_no_new_levels_means_no_email_and_the_clock_stays(monkeypatch):
    calls = fake_sender(monkeypatch)
    db = FakeDb(users=[person("u1", new_levels_sent=ago(3))])
    assert alert(db, [level("NQ", 70, 1, found=ago(5))]) == (0, 0)
    assert calls == []
    assert db.rows["users"][0]["new_levels_sent"] == ago(3)


def test_a_user_who_did_not_ask_gets_no_new_level_email(monkeypatch):
    calls = fake_sender(monkeypatch)
    db = FakeDb(users=[person("u1", new_levels_sent=ago(3))])
    assert alert(db, [level("NQ", 70, 1, found=ago(1))], settings={}) == (0, 0)
    assert calls == []


def test_new_levels_obey_the_timeframe_and_clean_choices(monkeypatch):
    calls = fake_sender(monkeypatch)
    db = FakeDb(users=[person("u1", new_levels_sent=ago(3))])
    levels = [level("NQ", 80, 1, "15m", found=ago(1)), level("NQ", 60, 2, "4h", found=ago(1))]
    picky = {"u1": chose(new_levels=True, timeframes=["4h"], clean="super")}
    assert alert(db, levels, settings=picky) == (0, 0)
    assert calls == []


def test_a_level_older_than_a_day_is_not_news_even_after_a_long_gap(monkeypatch):
    calls = fake_sender(monkeypatch)
    db = FakeDb(users=[person("u1", new_levels_sent=ago(300))])
    assert alert(db, [level("NQ", 70, 1, found=ago(30))]) == (0, 0)
    assert calls == []


def test_a_new_level_email_lists_at_most_ten(monkeypatch):
    sent = []

    def fake_send(api_key, sender, to, subject, html_body, text_body, key):
        sent.append(subject)

    monkeypatch.setattr(emails, "send_email", fake_send)
    db = FakeDb(users=[person("u1", new_levels_sent=ago(3))])
    alert(db, [level("NQ", 70, price, found=ago(1)) for price in range(1, 15)])
    assert sent == ["10 new levels: NQ"]


def test_a_failed_new_level_email_keeps_the_clock_so_the_next_run_tries_again(monkeypatch):
    fake_sender(monkeypatch, fail_for=["u1@x.y"])
    db = FakeDb(users=[person("u1", new_levels_sent=ago(3))])
    assert alert(db, [level("NQ", 70, 1, found=ago(1))]) == (0, 1)
    assert db.rows["users"][0]["new_levels_sent"] == ago(3)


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
