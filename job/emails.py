"""Sends each user one email a day: the cleanest levels on the markets they picked.

Run by .github/workflows/emails.yml. Safe to run twice in a day: an email that
already went out is skipped.
"""

import html
import os
import sys
import time
from datetime import datetime, timezone

import requests
from dotenv import load_dotenv
from supabase import create_client

LEVELS_PER_MARKET = 2  # the preview on the board shows the same number
BOARD_STATES = ["untouched", "tapped"]  # the levels the board lists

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
SIDE_COLOUR = {"high": "#a15c00", "low": "#0b6bcb"}


def rank_levels(levels, status):
    """Best first, the board's order: highest score, ties to the level nearer to price."""
    def distance(level):
        market = status.get(level["market"]) or {}
        if not market.get("atr_1h"):
            return 0
        return abs(level["price"] - market["last_price"]) / market["atr_1h"]

    return sorted(levels, key=lambda level: (-level["score"], distance(level)))


def format_price(price, decimals):
    return f"{price:,.{decimals}f}"


def pick_levels(ranked, symbols, markets):
    """The top few levels of each picked market, markets in the order given.

    The same price found on two timeframes counts once, as on the board.
    """
    rows = []
    for symbol in symbols:
        seen, best = set(), []
        for level in ranked:
            shown = (level["side"], format_price(level["price"], markets[symbol]["decimals"]))
            if level["market"] == symbol and shown not in seen:
                seen.add(shown)
                best.append(level)
        rows += best[:LEVELS_PER_MARKET]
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


def build_email(symbols, rows, markets, status, site_url):
    """Return one daily email as its subject, its HTML body and its plain-text body."""
    named = ", ".join(symbols[:4])
    if len(symbols) > 4:
        named += f" and {len(symbols) - 4} more"
    subject = f"Cleanest levels today: {named}"
    board = f"{site_url}/board"

    lines, table_rows = [], []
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

    text_body = "\n".join([
        subject, "", *lines, "",
        f"Open the board: {board}",
        f"Change markets or stop these emails: {board}?emails",
    ])
    html_body = (
        f'<div style="max-width:560px;margin:0 auto;padding:24px;color:{INK};'
        f'font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;font-size:14px">'
        f'<p style="margin:0 0 4px;font-size:12px;color:{MUTED}">BS Liquidity</p>'
        f'<h1 style="margin:0 0 14px;font-size:17px">{html.escape(subject)}</h1>'
        f'<table role="presentation" width="100%" cellspacing="0" cellpadding="0" '
        f'style="border-collapse:collapse;font-size:13px">{"".join(table_rows)}</table>'
        f'<p style="margin:22px 0 0"><a href="{board}" style="display:inline-block;padding:10px 16px;'
        f'border-radius:8px;background:{INK};color:#ffffff;text-decoration:none;font-weight:600">Open the board</a></p>'
        f'<p style="margin:22px 0 0;font-size:12px;color:{MUTED}">You get this because you picked these markets '
        f'on BS Liquidity. <a href="{board}?emails" style="color:{MUTED}">Change markets or stop these emails</a>.</p>'
        f'</div>'
    )
    return subject, html_body, text_body


def load_board(db):
    """Read the markets, each market's last price, and the levels the board lists."""
    markets = db.table("markets").select("symbol, unit, decimals, unit_size").execute().data
    status = db.table("market_status").select("market, last_price, atr_1h").execute().data
    levels = (
        db.table("levels")
        .select("market, timeframe, side, price, state, score")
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


def load_addresses(db):
    """Every user's email address, as {user id: address}, from the users table."""
    return {row["id"]: row["email"]
            for row in read_all(db, "users", "id, email", ["id"]) if row["email"]}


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


def send_waiting(db, ready, day, api_key, sender, pause=SEND_PAUSE):
    """Send this day's waiting emails and record how each went. Returns (sent, failed).

    `ready` maps a user id to (address, subject, HTML body, text body).
    """
    rows = db.table("emails").select("id, user_id, status, tries").eq("day", day).execute().data
    left = DAILY_LIMIT - sum(row["status"] == "sent" for row in rows)
    waiting = [row for row in rows if row["status"] == "waiting" and row["user_id"] in ready]

    sent = failed = 0
    for row in waiting[:max(left, 0)]:
        to, subject, html_body, text_body = ready[row["user_id"]]
        try:
            send_email(api_key, sender, to, subject, html_body, text_body,
                       key=f"daily/{row['user_id']}/{day}")
            change = {"status": "sent", "sent": datetime.now(timezone.utc).isoformat(), "error": None}
            sent += 1
        except Exception as error:
            tries = row["tries"] + 1
            change = {"tries": tries, "error": str(error)[:300],
                      "status": "failed" if tries >= MAX_TRIES else "waiting"}
            failed += 1
        db.table("emails").update(change).eq("id", row["id"]).execute()
        time.sleep(pause)
    return sent, failed


def main():
    """One run: work out who gets an email today, queue them, send what is waiting."""
    load_dotenv()
    missing = [name for name in REQUIRED if not os.environ.get(name)]
    if missing:
        sys.exit("Not set: " + ", ".join(missing))
    db = create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_SECRET_KEY"])
    site_url = os.environ["SITE_URL"].rstrip("/")
    day = datetime.now(timezone.utc).date().isoformat()

    markets, status, levels = load_board(db)
    ranked = rank_levels(levels, status)
    addresses = load_addresses(db)

    ready = {}
    for user_id, symbols in load_picks(db, list(markets)).items():
        rows = pick_levels(ranked, symbols, markets)
        if rows and user_id in addresses:
            ready[user_id] = (addresses[user_id], *build_email(symbols, rows, markets, status, site_url))

    queue_emails(db, list(ready), day)
    sent, failed = send_waiting(db, ready, day, os.environ["RESEND_API_KEY"], os.environ["EMAIL_FROM"])
    print(f"{day}: {len(ready)} users with picks, {sent} sent, {failed} failed")
    if failed:
        sys.exit(1)


if __name__ == "__main__":
    main()
