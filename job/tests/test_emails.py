from datetime import datetime, timedelta, timezone

import pytest

import emails
from emails import (START_SETTINGS, build_email, build_new_email, build_ready, build_welcome, preview_of,
                    describe_settings, drop_repeats, email_kind, filter_levels, format_away, format_price,
                    load_picks, load_settings, load_users, name_markets, new_levels, pick_levels,
                    queue_emails, rank_levels, read_all, send_email, send_waiting, send_welcomes,
                    start_clocks)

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


def level(market, score, price, timeframe="1h", side="high", state="untouched", found=None, last_touch=None):
    found = found or ago(100)
    return {"market": market, "timeframe": timeframe, "side": side, "price": price, "state": state,
            "score": score, "found": found, "last_touch": last_touch or found}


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
    # A header row names each column, so the number at the end is plainly the score.
    for name in ["Market", "Timeframe", "Side", "Level", "Away", "Score"]:
        assert f">{name}</th>" in html_body


def test_the_inbox_preview_shows_two_levels_then_counts_the_rest():
    lines = ["NQ 1W EQL 18,654.75  −2,345 handles  score 83", "GC 1D EQH 2,802.1  +63.6 ticks  score 82", "x", "y"]
    assert preview_of(lines) == ("NQ 1W EQL 18,654.75 −2,345 handles score 83; "
                                 "GC 1D EQH 2,802.1 +63.6 ticks score 82 and 2 more")
    assert preview_of(lines[:1]) == "NQ 1W EQL 18,654.75 −2,345 handles score 83"
    assert preview_of([]) == ""


def test_four_markets_are_named_and_the_rest_counted():
    assert name_markets(["NQ"]) == "NQ"
    assert name_markets(["A", "B", "C", "D"]) == "A, B, C, D"
    assert name_markets(["A", "B", "C", "D", "E", "F"]) == "A, B, C, D and 2 more"


def test_only_levels_on_the_chosen_timeframes_and_clean_enough_are_kept():
    levels = [level("NQ", 70, 1, "4h"), level("NQ", 59, 2, "4h"), level("NQ", 90, 3, "15m"),
              level("NQ", 50, 4, "1d")]
    kept = filter_levels(levels, chose(timeframes=["4h", "1d"], clean="super"))
    assert [row["score"] for row in kept] == [70]
    kept = filter_levels(levels, chose(timeframes=["4h", "1d"], clean="decent"))
    assert [row["score"] for row in kept] == [70, 59, 50]


def test_kinda_clean_keeps_every_score():
    assert len(filter_levels([level("NQ", 1, 1), level("NQ", 99, 2)], chose(clean="kinda"))) == 2


def test_a_level_is_new_only_if_found_after_the_last_email_on_a_picked_market():
    levels = [level("NQ", 70, 1, found=ago(1)), level("NQ", 70, 2, found=ago(5)),
              level("BTC", 70, 3, found=ago(1))]
    fresh = new_levels(levels, ["NQ"], NOW - timedelta(hours=3))
    assert [row["price"] for row in fresh] == [1]


def test_an_old_level_saved_again_as_a_new_row_is_not_new():
    # Found an hour ago, but its last touch was a week earlier: the scan re-saved an old level.
    old = level("NQ", 70, 1, "1h", found=ago(1), last_touch=ago(1 + 7 * 24))
    real = level("NQ", 70, 2, "1h", found=ago(1), last_touch=ago(5))
    assert new_levels([old, real], ["NQ"], NOW - timedelta(hours=3)) == [real]


def test_a_weekly_level_may_have_an_older_last_touch_and_still_be_new():
    # A weekly swing is only confirmed two weeks after its touch.
    weekly = level("NQ", 70, 1, "1w", found=ago(1), last_touch=ago(1 + 16 * 24))
    assert new_levels([weekly], ["NQ"], NOW - timedelta(hours=3)) == [weekly]


def test_repeats_of_one_price_keep_the_first():
    ranked = [level("BTC", 68, 47649.2, "15m", "low"), level("BTC", 63, 47649.4, "1h", "low"),
              level("NQ", 60, 47649, "1h", "low")]
    assert [row["timeframe"] for row in drop_repeats(ranked, MARKETS)] == ["15m", "1h"]
    assert [row["market"] for row in drop_repeats(ranked, MARKETS)] == ["BTC", "NQ"]


def test_a_choice_means_one_kind_of_email():
    assert email_kind(START_SETTINGS) == "daily"
    assert email_kind(chose(daily=False, new_levels=True)) == "new"
    assert email_kind(chose(daily=True, new_levels=True)) == "daily"
    assert email_kind(chose(daily=False, new_levels=False)) is None


def test_choices_are_described_in_plain_words():
    assert describe_settings(START_SETTINGS) == (
        "Once a day you get one email with the 2 cleanest levels on each of them.",
        "Timeframes: 15m, 1H, 4H, 1D, 1W. Decently clean: score 50 and up.")
    assert describe_settings(chose(daily=False, new_levels=True, timeframes=["1d", "4h"], clean="super")) == (
        "You get an email on days when a new level appears on them, never more than one a day.",
        "Timeframes: 4H, 1D. Super clean: score 60 and up.")
    assert describe_settings(chose(clean="kinda"))[1].endswith("Kinda clean: every level on the board.")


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


def email(to, mark=None):
    return {"to": to, "subject": "S", "html": "<p>h</p>", "text": "t", "mark": mark}


READY = {"u1": email("one@x.y"), "u2": email("two@x.y")}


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


ONLY_NEW = chose(daily=False, new_levels=True, clean="kinda")
NEWEST = ago(0.5)


def todays(levels, people_rows, settings, picks={"u1": ["NQ"]}, now=NOW):
    users = load_users(FakeDb(users=people_rows))
    return build_ready(users, picks, settings, levels, MARKETS, STATUS, now, NEWEST, "https://site")


def test_a_daily_user_gets_the_cleanest_levels_and_no_mark():
    ready = todays([level("NQ", 70, 1), level("NQ", 60, 2), level("NQ", 55, 3)], [person("u1")], {})
    assert list(ready) == ["u1"]
    assert ready["u1"]["to"] == "u1@x.y"
    assert ready["u1"]["subject"] == "Cleanest levels today: NQ"
    assert ready["u1"]["mark"] is None


def test_a_daily_user_with_no_level_clean_enough_gets_nothing():
    assert todays([level("NQ", 40, 1)], [person("u1")], {"u1": chose(clean="super")}) == {}


def test_a_new_levels_user_gets_only_what_was_found_since_their_mark():
    levels = [level("NQ", 70, 1, found=ago(1)), level("NQ", 90, 2, found=ago(5))]
    ready = todays(levels, [person("u1", new_levels_sent=ago(3))], {"u1": ONLY_NEW})
    assert ready["u1"]["subject"] == "New level: NQ 1H EQH"
    assert "score 70" in ready["u1"]["text"] and "score 90" not in ready["u1"]["text"]
    assert ready["u1"]["mark"] == NEWEST


def test_a_new_levels_user_gets_nothing_on_a_day_with_nothing_new():
    levels = [level("NQ", 70, 1, found=ago(5))]
    assert todays(levels, [person("u1", new_levels_sent=ago(3))], {"u1": ONLY_NEW}) == {}


def test_a_new_levels_user_with_no_mark_yet_gets_nothing():
    levels = [level("NQ", 70, 1, found=ago(1))]
    assert todays(levels, [person("u1")], {"u1": ONLY_NEW}) == {}


def test_new_levels_obey_the_timeframe_and_clean_choices():
    levels = [level("NQ", 80, 1, "15m", found=ago(1)), level("NQ", 59, 2, "4h", found=ago(1))]
    picky = {"u1": chose(daily=False, new_levels=True, timeframes=["4h"], clean="super")}
    assert todays(levels, [person("u1", new_levels_sent=ago(3))], picky) == {}


def test_a_level_older_than_two_days_is_not_news_even_after_a_long_gap():
    levels = [level("NQ", 70, 1, found=ago(60)), level("NQ", 70, 2, found=ago(40))]
    ready = todays(levels, [person("u1", new_levels_sent=ago(300))], {"u1": ONLY_NEW})
    assert ready["u1"]["subject"] == "New level: NQ 1H EQH"


def test_a_new_levels_email_lists_at_most_ten():
    levels = [level("NQ", 70, price, found=ago(1)) for price in range(1, 15)]
    ready = todays(levels, [person("u1", new_levels_sent=ago(3))], {"u1": ONLY_NEW})
    assert ready["u1"]["subject"] == "10 new levels: NQ"


def test_a_fast_clock_on_this_computer_does_not_hide_a_level():
    # The mark and the found times both come from the database, so this computer being an hour fast changes nothing.
    levels = [level("NQ", 70, 1, found=ago(0.2))]
    ready = todays(levels, [person("u1", new_levels_sent=ago(3))], {"u1": ONLY_NEW}, now=NOW + timedelta(hours=1))
    assert list(ready) == ["u1"]


def test_choosing_new_levels_starts_the_clock_once():
    db = FakeDb(users=[person("u1"), person("u2", new_levels_sent=ago(9)), person("u3")])
    users = load_users(db)
    start_clocks(db, users, {"u1": ["NQ"], "u2": ["NQ"], "u3": ["NQ"]}, {"u1": ONLY_NEW, "u2": ONLY_NEW}, NEWEST)
    marks = {row["id"]: row["new_levels_sent"] for row in db.rows["users"]}
    assert marks == {"u1": NEWEST, "u2": ago(9), "u3": None}
    assert users["u1"]["new_levels_sent"] == NEWEST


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


def test_a_sent_new_levels_email_moves_that_users_mark(monkeypatch):
    fake_sender(monkeypatch)
    db = FakeDb([waiting(1, "u1"), waiting(2, "u2")], users=[person("u1", new_levels_sent=ago(9)), person("u2")])
    ready = {"u1": email("one@x.y", mark=NEWEST), "u2": email("two@x.y")}
    assert run(db, ready) == (2, 0)
    first, second = db.rows["users"]
    assert first["new_levels_sent"] == NEWEST
    assert second["new_levels_sent"] is None


def test_a_failed_new_levels_email_keeps_the_mark_so_nothing_is_lost(monkeypatch):
    fake_sender(monkeypatch, fail_for=["one@x.y"])
    db = FakeDb([waiting(1, "u1")], users=[person("u1", new_levels_sent=ago(9))])
    assert run(db, {"u1": email("one@x.y", mark=NEWEST)}) == (0, 1)
    assert db.rows["users"][0]["new_levels_sent"] == ago(9)


def test_one_row_per_user_per_day_means_one_email_however_many_runs(monkeypatch):
    calls = fake_sender(monkeypatch)
    db = FakeDb([waiting(1, "u1")], users=[person("u1", new_levels_sent=ago(9))])
    for _ in range(5):
        run(db, {"u1": email("one@x.y", mark=NEWEST)})
    assert len(calls) == 1
