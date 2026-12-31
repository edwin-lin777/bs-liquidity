"""Sends the emails users asked for, about the markets they picked.

Nobody gets more than one levels email a day. Each user chooses which kind:
  daily       every day, the cleanest levels on their markets
  new levels  only on days when the scan found a level that was not there before

A new user also gets one welcome email, once. Each user also chooses which
timeframes count and how clean a level must be.

Run by .github/workflows/emails.yml after every scan. Safe to run again and
again: the emails table allows one row per user per day, so nothing is sent twice.
"""

import html
import os
import sys
import time
from datetime import datetime, timedelta, timezone

import requests
from dotenv import load_dotenv
from supabase import create_client

LEVELS_PER_MARKET = 2  # in the daily email. The preview on the board shows the same number
NEW_LEVELS_PER_EMAIL = 10  # a new-level email lists at most this many, best first
BOARD_STATES = ["untouched", "tapped"]  # the levels the board lists

# The lowest score a level needs for each "how clean" choice. The board's dialog shows the same numbers.
CLEAN_SCORE = {"super": 60, "decent": 50, "kinda": 0}
CLEAN_LABEL = {"super": "Super clean", "decent": "Decently clean", "kinda": "Kinda clean"}

# What a user gets until they choose something else. The same as the table's own defaults.
START_SETTINGS = {"daily": True, "new_levels": False,
                  "timeframes": ["15m", "1h", "4h", "1d", "1w"], "clean": "decent"}

DAILY_HOUR = 6  # UTC. The day's email goes out on the first run at or after this hour
NEW_LEVEL_WINDOW = timedelta(hours=48)  # a level found longer ago than this is no longer news

# The scan sometimes saves an old level again as a new row, for example when its first touch
# drops out of the candles it reads. So a level only counts as new if its last touch was
# recent when the scan found it. Each allowance covers the two candles a swing needs to be
# confirmed plus a closed market, except 15m, where a weekend would let everything through.
NEWS_TOUCH_AGE = {"15m": timedelta(days=1), "1h": timedelta(days=3), "4h": timedelta(days=4),
                  "1d": timedelta(days=7), "1w": timedelta(days=28)}

MAX_TRIES = 3  # an email that fails this many times is given up on
DAILY_LIMIT = 100  # Resend's free plan sends at most 100 emails a day
SEND_PAUSE = 0.6  # seconds between sends, Resend allows about 2 a second
SEND_TIMEOUT = 20  # seconds to wait for Resend to answer
RESEND_URL = "https://api.resend.com/emails"
PAGE = 1000  # Supabase hands back at most 1,000 rows per request

# Read from .env on this PC, and from the repo's secrets on GitHub.
REQUIRED = ["SUPABASE_URL", "SUPABASE_SECRET_KEY", "RESEND_API_KEY", "EMAIL_FROM", "SITE_URL"]

TIMEFRAME_LABEL = {"15m": "15m", "1h": "1H", "4h": "4H", "1d": "1D", "1w": "1W"}
INK, MUTED, LINE = "#15181c", "#5d646d", "#e3e5e9"
SIDE_COLOUR = {"high": "#0b6bcb", "low": "#c62a2f"}  # equal highs blue, equal lows red


def rank_levels(levels, status):
    """Best first, the board's order: highest score, ties to the level nearer to price."""
    def distance(level):
        market = status.get(level["market"]) or {}
        if not market.get("atr_1h"):
            return 0
        return abs(level["price"] - market["last_price"]) / market["atr_1h"]

    return sorted(levels, key=lambda level: (-level["score"], distance(level)))


def filter_levels(levels, settings):
    """Keep the levels on a user's timeframes that are clean enough for them."""
    lowest = CLEAN_SCORE[settings["clean"]]
    return [level for level in levels
            if level["timeframe"] in settings["timeframes"] and level["score"] >= lowest]


def new_levels(levels, symbols, since):
    """The levels on these markets that are really new: first found after `since`, with a recent last touch."""
    fresh = []
    for level in levels:
        found = datetime.fromisoformat(level["found"])
        touch_age = found - datetime.fromisoformat(level["last_touch"])
        if level["market"] in symbols and found > since and touch_age <= NEWS_TOUCH_AGE[level["timeframe"]]:
            fresh.append(level)
    return fresh


def email_kind(settings):
    """Which email a user's choices mean: "daily", "new" or None. Both ticked counts as daily."""
    if settings["daily"]:
        return "daily"
    return "new" if settings["new_levels"] else None


def format_price(price, decimals):
    return f"{price:,.{decimals}f}"


def drop_repeats(ranked, markets):
    """Of levels that show the same market, side and price, keep the first. The board does the same."""
    seen, kept = set(), []
    for level in ranked:
        decimals = markets[level["market"]]["decimals"]
        shown = (level["market"], level["side"], format_price(level["price"], decimals))
        if shown not in seen:
            seen.add(shown)
            kept.append(level)
    return kept


def pick_levels(ranked, symbols, markets):
    """The top few levels of each picked market, markets in the order given."""
    rows = []
    for symbol in symbols:
        of_market = [level for level in ranked if level["market"] == symbol]
        rows += drop_repeats(of_market, markets)[:LEVELS_PER_MARKET]
    return rows


def format_away(distance, market):
    """A distance in the market's own unit, written the way the board writes it."""
    units = distance / market["unit_size"]
    sign = "+" if units >= 0 else "−"
    size = abs(units)
    amount = f"{int(size + 0.5):,}" if size >= 100 else f"{size:.1f}"
    if market["unit"] == "dollars":
        return f"{sign}${amount}"
    return f"{sign}{amount} {market['unit']}"


def name_markets(symbols):
    """Up to four market names, then a count of the rest: "NQ, GC, BTC, ES and 2 more"."""
    named = ", ".join(symbols[:4])
    if len(symbols) > 4:
        named += f" and {len(symbols) - 4} more"
    return named


def describe_settings(settings):
    """A user's choices as two plain sentences, for the welcome email."""
    if email_kind(settings) == "daily":
        when = f"once a day you get one email with the {LEVELS_PER_MARKET} cleanest levels on each of them"
    else:
        when = "you get an email on days when a new level appears on them, never more than one a day"
    timeframes = ", ".join(TIMEFRAME_LABEL[timeframe] for timeframe in TIMEFRAME_LABEL
                           if timeframe in settings["timeframes"])
    lowest = CLEAN_SCORE[settings["clean"]]
    clean = "every level on the board" if lowest == 0 else f"score {lowest} and up"
    return (f"{when[0].upper()}{when[1:]}.",
            f"Timeframes: {timeframes}. {CLEAN_LABEL[settings['clean']]}: {clean}.")


def email_page(title, middle, board, small_print, preview=""):
    """The look every email shares: small name, bold title, the middle part, a button, small print.

    `preview` is hidden in the email itself. Inboxes show it next to the subject, before the email is opened.
    """
    return (
        f'<div style="display:none;max-height:0;overflow:hidden">{html.escape(preview)}</div>'
        f'<div style="max-width:560px;margin:0 auto;padding:24px;color:{INK};'
        f'font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;font-size:14px;line-height:1.5">'
        f'<p style="margin:0 0 4px;font-size:12px;color:{MUTED}">BS Liquidity</p>'
        f'<h1 style="margin:0 0 14px;font-size:17px;line-height:1.3">{html.escape(title)}</h1>'
        f'{middle}'
        f'<p style="margin:22px 0 0"><a href="{board}" style="display:inline-block;padding:10px 16px;'
        f'border-radius:8px;background:{INK};color:#ffffff;text-decoration:none;font-weight:600">Open the board</a></p>'
        f'<p style="margin:22px 0 0;font-size:12px;color:{MUTED}">{small_print} '
        f'<a href="{board}?emails" style="color:{MUTED}">Change markets or stop these emails</a>.</p>'
        f'</div>'
    )


def levels_table(rows, markets, status):
    """The list of levels in an email, as plain-text lines and as an HTML table."""
    lines, table_rows = [], []
    head = f"padding:0 6px 7px;border-bottom:1px solid {LINE};font-size:11px;font-weight:400;color:{MUTED}"
    table_rows.append(
        f'<tr><th style="{head}" align="left">Market</th><th style="{head}" align="left">Timeframe</th>'
        f'<th style="{head}" align="left">Side</th><th style="{head}" align="right">Level</th>'
        f'<th style="{head}" align="right">Away</th><th style="{head}" align="right">Score</th></tr>'
    )
    for level in rows:
        market = markets[level["market"]]
        side = "EQH" if level["side"] == "high" else "EQL"
        timeframe = TIMEFRAME_LABEL[level["timeframe"]]
        price = format_price(level["price"], market["decimals"])
        away = format_away(level["price"] - status[level["market"]]["last_price"], market)
        tapped = " (tapped)" if level["state"] == "tapped" else ""
        lines.append(f"{level['market']} {timeframe} {side} {price}  {away}  score {level['score']}{tapped}")
        cell = f"padding:9px 6px;border-bottom:1px solid {LINE}"
        table_rows.append(
            f'<tr><td style="{cell}"><b>{html.escape(level["market"])}</b>'
            f'<span style="color:{MUTED}">{tapped}</span></td>'
            f'<td style="{cell};color:{MUTED}">{timeframe}</td>'
            f'<td style="{cell};color:{SIDE_COLOUR[level["side"]]};font-weight:600">{side}</td>'
            f'<td style="{cell}" align="right">{price}</td>'
            f'<td style="{cell};color:{MUTED}" align="right">{html.escape(away)}</td>'
            f'<td style="{cell}" align="right"><b>{level["score"]}</b></td></tr>'
        )
    table = (f'<table role="presentation" width="100%" cellspacing="0" cellpadding="0" '
             f'style="border-collapse:collapse;font-size:13px;line-height:normal">{"".join(table_rows)}</table>')
    return lines, table


def preview_of(lines):
    """The first two levels in a few words, for the line an inbox shows next to the subject."""
    shown = "; ".join(" ".join(line.split()) for line in lines[:2])
    return shown + (f" and {len(lines) - 2} more" if len(lines) > 2 else "")


def links(board):
    """The two lines that end every plain-text email."""
    return [f"Open the board: {board}", f"Change markets or stop these emails: {board}?emails"]


def build_welcome(symbols, settings, site_url):
    """Return the one-time welcome email as its subject, its HTML body and its plain-text body."""
    subject = "Your emails are on"
    board = f"{site_url}/board"
    count = f"{len(symbols)} market" + ("" if len(symbols) == 1 else "s")
    picked = f"You picked {count}: {name_markets(symbols)}."
    when, which = describe_settings(settings)
    meaning = "Cleanest means the touches line up, price swung away between them, and the timeframe is bigger."

    text_body = "\n".join([subject, "", picked, "", when, which, "", meaning, "", *links(board)])
    middle = (f'<p style="margin:0 0 14px">{html.escape(picked)}</p>'
              f'<p style="margin:0 0 14px">{html.escape(when)}<br>{html.escape(which)}</p>'
              f'<p style="margin:0">{meaning}</p>')
    return subject, email_page(subject, middle, board, "This one is only sent once."), text_body


def build_email(symbols, rows, markets, status, site_url):
    """Return one daily email as its subject, its HTML body and its plain-text body."""
    subject = f"Cleanest levels today: {name_markets(symbols)}"
    board = f"{site_url}/board"
    lines, table = levels_table(rows, markets, status)
    text_body = "\n".join([subject, "", *lines, "", *links(board)])
    small_print = "You get this because you picked these markets on BS Liquidity."
    return subject, email_page(subject, table, board, small_print, preview_of(lines)), text_body


def build_new_email(rows, markets, status, site_url):
    """Return one new-level email as its subject, its HTML body and its plain-text body."""
    if len(rows) == 1:
        level = rows[0]
        side = "EQH" if level["side"] == "high" else "EQL"
        subject = f"New level: {level['market']} {TIMEFRAME_LABEL[level['timeframe']]} {side}"
    else:
        symbols = list(dict.fromkeys(level["market"] for level in rows))  # each market once, in order
        subject = f"{len(rows)} new levels: {name_markets(symbols)}"
    board = f"{site_url}/board"
    lines, table = levels_table(rows, markets, status)
    text_body = "\n".join([subject, "", *lines, "", *links(board)])
    small_print = "You get this because you asked for new levels on these markets."
    return subject, email_page(subject, table, board, small_print, preview_of(lines)), text_body


def load_board(db):
    """Read the markets, each market's last price, and the levels the board lists."""
    markets = db.table("markets").select("symbol, unit, decimals, unit_size").execute().data
    status = db.table("market_status").select("market, last_price, atr_1h").execute().data
    levels = (
        db.table("levels")
        .select("market, timeframe, side, price, state, score, found, last_touch")
        .eq("active", True)
        .in_("state", BOARD_STATES)
        .order("score", desc=True)
        .execute()
        .data
    )
    return ({row["symbol"]: row for row in markets},
            {row["market"]: row for row in status},
            levels)


def read_all(db, table, columns, order):
    """Read every row of a table, a page at a time. `order` keeps the pages from overlapping."""
    rows, start = [], 0
    while True:
        query = db.table(table).select(columns)
        for column in order:
            query = query.order(column)
        page = query.range(start, start + PAGE - 1).execute().data
        rows += page
        if len(page) < PAGE:
            return rows
        start += PAGE


def load_picks(db, symbols):
    """Each user's picked markets, as {user id: [symbols]}, in the order of `symbols`."""
    picks = {}
    for row in read_all(db, "email_markets", "user_id, market", ["user_id", "market"]):
        picks.setdefault(row["user_id"], []).append(row["market"])
    return {user: [symbol for symbol in symbols if symbol in picked]
            for user, picked in picks.items()}


def load_users(db):
    """Every user who has an email address, as {user id: their row}."""
    rows = read_all(db, "users", "id, email, welcomed, new_levels_sent", ["id"])
    return {row["id"]: row for row in rows if row["email"]}


def load_settings(db):
    """Each user's email choices, as {user id: choices}. A user with no row is not in it."""
    rows = read_all(db, "email_settings", "user_id, daily, new_levels, timeframes, clean", ["user_id"])
    return {row["user_id"]: row for row in rows}


def queue_emails(db, user_ids, day):
    """Add one waiting row per user for this day. A row that is already there is left alone."""
    rows = [{"user_id": user_id, "day": day} for user_id in user_ids]
    if rows:
        db.table("emails").upsert(rows, on_conflict="user_id,day", ignore_duplicates=True).execute()


def send_email(api_key, sender, to, subject, html_body, text_body, key):
    """Send one email through Resend. Resend refuses to send the same key twice within a day."""
    reply = requests.post(
        RESEND_URL,
        headers={"Authorization": f"Bearer {api_key}", "Idempotency-Key": key},
        json={"from": sender, "to": [to], "subject": subject, "html": html_body, "text": text_body},
        timeout=SEND_TIMEOUT,
    )
    if not reply.ok:
        raise RuntimeError(f"Resend said {reply.status_code}: {reply.text[:200]}")


def build_ready(users, picks, settings, levels, markets, status, now, newest, site_url):
    """Work out today's one email for each user, as {user id: email}. Nothing to say means no email.

    `newest` is the found time of the newest level read. A new-levels user who gets this email
    has then seen everything up to it, so it becomes their mark once the email is sent.
    """
    ready = {}
    for user_id, symbols in picks.items():
        user = users[user_id]
        chosen = settings.get(user_id, START_SETTINGS)
        wanted = filter_levels(levels, chosen)
        kind, mark = email_kind(chosen), None
        if kind == "daily":
            rows = pick_levels(rank_levels(wanted, status), symbols, markets)
            build = build_email(symbols, rows, markets, status, site_url)
        elif kind == "new" and user["new_levels_sent"]:
            since = max(datetime.fromisoformat(user["new_levels_sent"]), now - NEW_LEVEL_WINDOW)
            fresh = rank_levels(new_levels(wanted, symbols, since), status)
            rows = drop_repeats(fresh, markets)[:NEW_LEVELS_PER_EMAIL]
            build, mark = build_new_email(rows, markets, status, site_url), newest
        else:
            continue
        if rows:
            subject, html_body, text_body = build
            ready[user_id] = {"to": user["email"], "subject": subject, "html": html_body,
                              "text": text_body, "mark": mark}
    return ready


def start_clocks(db, users, picks, settings, newest):
    """Give each user who just chose new-levels emails a starting mark, so old levels are not sent as new."""
    for user_id in picks:
        chosen = settings.get(user_id, START_SETTINGS)
        if email_kind(chosen) == "new" and not users[user_id]["new_levels_sent"]:
            db.table("users").update({"new_levels_sent": newest}).eq("id", user_id).execute()
            users[user_id]["new_levels_sent"] = newest


def send_waiting(db, ready, day, api_key, sender, pause=SEND_PAUSE):
    """Send this day's waiting emails and record how each went. Returns (sent, failed).

    `ready` is what build_ready returns. One row per user per day, so one email per user per day.
    """
    rows = db.table("emails").select("id, user_id, status, tries").eq("day", day).execute().data
    left = DAILY_LIMIT - sum(row["status"] == "sent" for row in rows)
    waiting = [row for row in rows if row["status"] == "waiting" and row["user_id"] in ready]

    sent = failed = 0
    for row in waiting[:max(left, 0)]:
        email = ready[row["user_id"]]
        try:
            send_email(api_key, sender, email["to"], email["subject"], email["html"], email["text"],
                       key=f"daily/{row['user_id']}/{day}")
            change = {"status": "sent", "sent": datetime.now(timezone.utc).isoformat(), "error": None}
            sent += 1
        except Exception as error:
            tries = row["tries"] + 1
            change = {"tries": tries, "error": str(error)[:300],
                      "status": "failed" if tries >= MAX_TRIES else "waiting"}
            failed += 1
        db.table("emails").update(change).eq("id", row["id"]).execute()
        if change["status"] == "sent" and email["mark"]:
            # They have now been shown every level up to this one.
            db.table("users").update({"new_levels_sent": email["mark"]}).eq("id", row["user_id"]).execute()
        time.sleep(pause)
    return sent, failed


def send_welcomes(db, users, picks, settings, site_url, api_key, sender, pause=SEND_PAUSE):
    """Send the welcome email to each user who picked markets and never got it. Returns (sent, failed).

    A failed send is not recorded, so the next run tries that user again.
    """
    sent = failed = 0
    for user_id, symbols in picks.items():
        user = users.get(user_id)
        if not user or user["welcomed"] or not symbols:
            continue
        chosen = settings.get(user_id, START_SETTINGS)
        subject, html_body, text_body = build_welcome(symbols, chosen, site_url)
        try:
            send_email(api_key, sender, user["email"], subject, html_body, text_body,
                       key=f"welcome/{user_id}")
            stamp = datetime.now(timezone.utc).isoformat()
            db.table("users").update({"welcomed": stamp}).eq("id", user_id).execute()
            sent += 1
        except Exception as error:
            print(f"welcome to {user_id} failed: {error}")
            failed += 1
        time.sleep(pause)
    return sent, failed


def main():
    """One run: welcome new users, and from DAILY_HOUR on send each user their one email for the day."""
    load_dotenv()
    missing = [name for name in REQUIRED if not os.environ.get(name)]
    if missing:
        sys.exit("Not set: " + ", ".join(missing))
    db = create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_SECRET_KEY"])
    api_key, sender = os.environ["RESEND_API_KEY"], os.environ["EMAIL_FROM"]
    site_url = os.environ["SITE_URL"].rstrip("/")
    now = datetime.now(timezone.utc)
    day = now.date().isoformat()

    markets, status, levels = load_board(db)
    users = load_users(db)
    settings = load_settings(db)
    picks = {user_id: symbols for user_id, symbols in load_picks(db, list(markets)).items()
             if user_id in users and symbols}
    # What counts as new is judged on the database's clock, never on this computer's.
    newest = max((datetime.fromisoformat(level["found"]) for level in levels), default=now).isoformat()

    welcomed, welcomes_failed = send_welcomes(db, users, picks, settings, site_url, api_key, sender)
    start_clocks(db, users, picks, settings, newest)

    sent = failed = 0
    if now.hour >= DAILY_HOUR:
        ready = build_ready(users, picks, settings, levels, markets, status, now, newest, site_url)
        queue_emails(db, list(ready), day)
        sent, failed = send_waiting(db, ready, day, api_key, sender)

    print(f"{now:%Y-%m-%d %H:%M} UTC: {len(picks)} users with picks | "
          f"welcome {welcomed} sent, {welcomes_failed} failed | "
          f"levels email {sent} sent, {failed} failed")
    if failed or welcomes_failed:
        sys.exit(1)


if __name__ == "__main__":
    main()
