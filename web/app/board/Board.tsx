"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { START_SETTINGS, getEmailMarkets, getEmailSettings, hasStoredSession, signOut, watchAccount } from "@/lib/account";
import type { Account, EmailSettings } from "@/lib/account";
import { IS_SAMPLE, getCandles } from "@/lib/data";
import type { Candle, Level, Market, MarketStatus, Side, Timeframe } from "@/lib/data";
import Emails, { EMAILS_PENDING_KEY } from "./Emails";
import type { EmailStep } from "./Emails";
import MarketIcon from "./MarketIcon";
import {
  CLOSENESS,
  GROUPS,
  SCORE_PARTS,
  TF_LABEL,
  TIMEFRAMES,
  byKey,
  candlesAway,
  formatAge,
  formatPrice,
  inUnits,
  isThisClose,
  levelId,
  mergeTimeframes,
  reason,
  sideClass,
  sideText,
  tradingViewUrl,
  updatedText,
} from "./helpers";
import type { Closeness, Row } from "./helpers";
import { HINT_KEY, WATCHLIST_KEY, read, store, useStored, useStoredList } from "./stored";

const GITHUB_URL = "https://github.com/edwin-lin777/bs-liquidity";
const ROWS_PER_PAGE = 20;

function Logo({ size }: { size: number }) {
  const drop = "M24 2.7C20.5 13.2 10 21.6 10 30.7A14 14 0 0 0 38 30.7C38 21.6 27.5 13.2 24 2.7Z";
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
      <path
        d="M24 17.5C21 11.5 13 7.5 4.5 8.5C7 16.5 14 22.5 20.5 24C20.5 28.5 19 32.5 16.5 36H31.5C29 32.5 27.5 28.5 27.5 24C34 22.5 41 16.5 43.5 8.5C35 7.5 27 11.5 24 17.5ZM16.5 36H31.5L32 42H16Z"
        fill="#1c2024"
        stroke="#1c2024"
        strokeWidth="1.6"
        strokeLinejoin="round"
        transform="translate(24 36) scale(.42) rotate(-12) translate(-24 -36)"
      />
      <path d="M10.53 34.5A14 14 0 0 0 37.47 34.5Z" fill="#0090ff" />
      <path
        d="M28.5 14.95C28.13 16.07 27 16.98 27 17.95A1.5 1.5 0 0 0 30 17.95C30 16.98 28.88 16.07 28.5 14.95Z"
        fill="#0090ff"
        transform="rotate(-20 28.5 17.8)"
      />
      <path d={drop} fill="none" stroke="#1c2024" strokeWidth="2.8" strokeLinejoin="round" />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <circle cx="7" cy="7" r="4.5" />
      <path d="M10.5 10.5 14 14" />
    </svg>
  );
}

function Star({ symbol, on, onToggle }: { symbol: string; on: boolean; onToggle: (symbol: string) => void }) {
  return (
    <span
      className={on ? "st on" : "st"}
      role="button"
      aria-label={"Watch " + symbol}
      onClick={(e) => {
        // The star sits inside a row. Without this the click would also select the row.
        e.stopPropagation();
        onToggle(symbol);
      }}
    >
      ★
    </span>
  );
}

function Meter({ value }: { value: number }) {
  return (
    <span className="meter">
      <i style={{ width: value + "%" }} />
    </span>
  );
}

function Units({ value }: { value: { text: string; unit: string } }) {
  return (
    <>
      {value.text}
      {value.unit && <u>{value.unit}</u>}
    </>
  );
}

function PriceTag({ x, y, width, text, solid, color }: { x: number; y: number; width: number; text: string; solid: boolean; color: string }) {
  return (
    <>
      <rect x={x} y={(y - 9).toFixed(1)} width={width} height="18" rx="4" style={{ fill: solid ? color : "var(--panel)", stroke: color }} />
      <text x={x + width / 2} y={(y + 4).toFixed(1)} textAnchor="middle" style={{ font: "500 10.5px var(--num)", fill: solid ? "var(--panel)" : color }}>
        {text}
      </text>
    </>
  );
}

function Chart({ level, market, candles, width, height }: { level: Level; market: Market; candles: Candle[]; width: number; height: number }) {
  // Same size as the real chart, so the panel does not jump while candles load.
  if (!candles.length) return <svg viewBox={`0 0 ${width} ${height}`} width="100%" style={{ display: "block" }} aria-hidden="true" />;
  const c = candles;
  const tol = level.tolerance;
  const indexOf = new Map(c.map((k, i) => [Date.parse(k.time), i]));
  const touches = level.touch_points.map((t) => indexOf.get(Date.parse(t.time)) ?? -1);
  const first = Math.max(0, touches[0]);

  // Start a little before the first touch, however old it is, and show at least 70 candles.
  const k0 = Math.max(0, Math.min(first - 8, c.length - 70));
  const n = c.length - k0;
  const tagSpace = 78;
  const plotWidth = width - tagSpace;
  let lo = Infinity;
  let hi = -Infinity;
  for (let k = k0; k < c.length; k++) {
    lo = Math.min(lo, c[k].low);
    hi = Math.max(hi, c[k].high);
  }
  const bandLow = level.side === "high" ? level.price - tol : level.price;
  const bandHigh = level.side === "high" ? level.price : level.price + tol;
  lo = Math.min(lo, bandLow);
  hi = Math.max(hi, bandHigh);
  const pad = (hi - lo) * 0.07;
  lo -= pad;
  hi += pad;
  const X = (k: number) => ((k - k0 + 0.5) * plotWidth) / n;
  const Y = (v: number) => 6 + ((hi - v) / (hi - lo)) * (height - 12);
  const bodyWidth = Math.max(1, (plotWidth / n) * 0.6);

  let wicks = "";
  let up = "";
  let down = "";
  for (let k = k0; k < c.length; k++) {
    const b = c[k];
    const x = X(k);
    wicks += `M${x.toFixed(1)} ${Y(b.high).toFixed(1)}V${Y(b.low).toFixed(1)}`;
    const y1 = Y(Math.max(b.open, b.close));
    const y2 = Math.max(y1 + 1, Y(Math.min(b.open, b.close)));
    const box = `M${(x - bodyWidth / 2).toFixed(1)} ${y1.toFixed(1)}h${bodyWidth.toFixed(1)}V${y2.toFixed(1)}h${(-bodyWidth).toFixed(1)}Z`;
    if (b.close >= b.open) up += box;
    else down += box;
  }

  const color = level.side === "high" ? "var(--eqh)" : "var(--eql)";
  const startX = X(Math.max(first, k0));
  const levelY = Y(level.price);
  const close = c[c.length - 1].close;
  // Keep the two price tags from sitting on top of each other.
  let closeTagY = Y(close);
  if (Math.abs(closeTagY - levelY) < 18) closeTagY = closeTagY > levelY ? levelY + 18 : levelY - 18;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width="100%"
      style={{ display: "block" }}
      role="img"
      aria-label={`${market.symbol} ${TF_LABEL[level.timeframe]} chart`}
    >
      <rect
        x={startX.toFixed(1)}
        y={Y(bandHigh).toFixed(1)}
        width={(plotWidth - startX).toFixed(1)}
        height={Math.max(1, Y(bandLow) - Y(bandHigh)).toFixed(1)}
        style={{ fill: color, opacity: 0.14 }}
      />
      <path d={wicks} style={{ stroke: "var(--dim)", strokeWidth: 1, fill: "none" }} />
      <path d={up} style={{ fill: "var(--panel)", stroke: "var(--mut)", strokeWidth: 1 }} />
      <path d={down} style={{ fill: "var(--mut)" }} />
      <line x1={startX.toFixed(1)} x2={plotWidth} y1={levelY.toFixed(1)} y2={levelY.toFixed(1)} style={{ stroke: color, strokeWidth: 1.6 }} />
      <line
        x1="0"
        x2={plotWidth}
        y1={Y(close).toFixed(1)}
        y2={Y(close).toFixed(1)}
        style={{ stroke: "var(--ink)", strokeWidth: 1, strokeDasharray: "2 3", opacity: 0.6 }}
      />
      {touches.map((k, i) =>
        k >= k0 ? (
          <circle
            key={i}
            cx={X(k).toFixed(1)}
            cy={Y(level.touch_points[i].price).toFixed(1)}
            r="4.5"
            style={{ fill: "none", stroke: color, strokeWidth: 1.6 }}
          />
        ) : null,
      )}
      <PriceTag x={plotWidth + 6} y={levelY} width={tagSpace - 10} text={formatPrice(market, level.price)} solid={false} color={color} />
      <PriceTag x={plotWidth + 6} y={closeTagY} width={tagSpace - 10} text={formatPrice(market, close)} solid color="var(--ink)" />
    </svg>
  );
}

function Detail({
  level,
  market,
  status,
  candles,
  copied,
  onCopy,
  watched,
  onToggleWatch,
}: {
  level: Level;
  market: Market;
  status: MarketStatus;
  candles: Candle[];
  copied: boolean;
  onCopy: (price: string) => void;
  watched: boolean;
  onToggleWatch: (symbol: string) => void;
}) {
  const price = formatPrice(market, level.price);
  return (
    <>
      <div className="ph">
        <MarketIcon symbol={market.symbol} big />
        <div>
          <b className="sym">{market.symbol}</b>
          <span className="nm">{market.name}</span>
        </div>
        <span className="tf">{TF_LABEL[level.timeframe]}</span>
        <span className={"sd " + sideClass(level)} title={level.side === "high" ? "Equal highs" : "Equal lows"}>{sideText(level)}</span>
        {level.state === "tapped" && (
                    <em className="tp" title="Price came back to this level and has not gone past it">
                      tapped
                    </em>
                  )}
        <span className="sp" />
        <Star symbol={market.symbol} on={watched} onToggle={onToggleWatch} />
      </div>
      <div className="ch">
        <Chart level={level} market={market} candles={candles} width={368} height={230} />
      </div>
      <div className="kv">
        <div>
          <small>Away</small>
          <b>
            <Units value={inUnits(market, level.price - status.last_price, "signed")} />
          </b>
        </div>
        <div>
          <small>Touches</small>
          <b>{level.touches}</b>
        </div>
        <div>
          <small>Age</small>
          <b>{formatAge(level, status)}</b>
        </div>
        <div>
          <small>Equal within</small>
          <b>
            <Units value={inUnits(market, level.tolerance, "plusminus")} />
          </b>
        </div>
      </div>
      <p className="why">
        <b>Score {level.score}.</b> {reason(market, level)}
      </p>
      <div className="parts">
        {SCORE_PARTS.map(([key, label]) => (
          <div key={key}>
            <span>{label}</span>
            <Meter value={level[key]} />
            <em>{level[key]}</em>
          </div>
        ))}
      </div>
      <div className="btns">
        <button type="button" className="pri" onClick={() => onCopy(price)}>
          {copied ? "Copied" : "Copy " + price}
        </button>
        <a className="sec" href={tradingViewUrl(market, level.timeframe)} target="_blank" rel="noopener">
          TradingView ↗
        </a>
      </div>
    </>
  );
}

/** The current time, refreshed every half minute. Empty on the server, which cannot know the visitor's clock. */
function useNow() {
  return useSyncExternalStore(
    (onChange) => {
      const id = setInterval(onChange, 30000);
      return () => clearInterval(id);
    },
    () => Math.floor(Date.now() / 30000) * 30000,
    () => null,
  );
}

// For a value that is read once and never changes while the page is open.
const never = () => () => {};

function CogIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
    </svg>
  );
}

/** The Google photo, or the first letter of the name when there is no photo or it will not load. */
function Avatar({ account, size }: { account: Account; size: number }) {
  const [failed, setFailed] = useState(false);
  if (account.picture && !failed) {
    return (
      // A plain <img>: the photo is on Google's servers, which next/image would have to be told to trust.
      // eslint-disable-next-line @next/next/no-img-element
      <img className="av" src={account.picture} alt="" width={size} height={size} referrerPolicy="no-referrer" onError={() => setFailed(true)} />
    );
  }
  return (
    <span className="av" style={{ width: size, height: size, fontSize: size * 0.43 }} aria-hidden="true">
      {(account.name ?? account.email).trim().charAt(0).toUpperCase()}
    </span>
  );
}

type View = {
  group: string;
  timeframes: Timeframe[];
  side: Side | "both";
  closeness: Closeness;
  search: string;
  limit: number;
  help: boolean;
  copied: boolean;
  selectedId: string | null;
  selectedMarket: string | null;
};

const SIDES: [Side | "both", string][] = [
  ["both", "Both"],
  ["high", "Highs"],
  ["low", "Lows"],
];

// If a filter hides the selected level, move to another level of the same market, else to the top row.
function pick(rows: Row[], view: View) {
  return (
    rows.find((x) => levelId(x.level) === view.selectedId) ??
    rows.find((x) => x.level.market === view.selectedMarket) ??
    rows[0]
  );
}

const candleKey = (level: Level) => level.market + "|" + level.timeframe;

export default function Board({
  markets,
  status,
  levels,
  candles,
}: {
  markets: Market[];
  status: MarketStatus[];
  /** Already ranked, best first. */
  levels: Level[];
  /** Candles for the first level, the one selected on load. */
  candles: Candle[];
}) {
  const marketOf = byKey(markets, "symbol");
  const statusOf = byKey(status, "market");

  // Saved in the browser. Both are empty on the server, so the hint only appears once the page is live.
  const watchlist = useStoredList(WATCHLIST_KEY);
  const hintDismissed = useStored(HINT_KEY, "1") === "1";
  const now = useNow();

  const visible = (view: View, watched: string[]) => {
    const search = view.search.trim().toUpperCase();
    const kept = levels.filter((level) => {
      const market = marketOf[level.market];
      const inGroup =
        view.group === "All" ||
        (view.group === "Watch" ? watched.includes(market.symbol) : market.market_group === view.group);
      return (
        inGroup &&
        market.symbol.includes(search) &&
        view.timeframes.includes(level.timeframe) &&
        (view.side === "both" || level.side === view.side) &&
        isThisClose(candlesAway(level, statusOf[level.market]), view.closeness)
      );
    });
    return mergeTimeframes(kept, marketOf);
  };

  const settle = (view: View, watched: string[]): View => {
    const row = pick(visible(view, watched), view);
    return {
      ...view,
      selectedId: row ? levelId(row.level) : null,
      selectedMarket: row ? row.level.market : null,
    };
  };

  const [view, setView] = useState<View>(() =>
    settle(
      {
        group: "All",
        timeframes: TIMEFRAMES,
        side: "both",
        closeness: "any",
        search: "",
        limit: ROWS_PER_PAGE,
        help: false,
        copied: false,
        selectedId: null,
        selectedMarket: null,
      },
      [],
    ),
  );
  const change = (patch: Partial<View>) => setView((v) => settle({ ...v, copied: false, ...patch }, watchlist));

  const toggleWatch = (symbol: string) => {
    const next = watchlist.includes(symbol) ? watchlist.filter((x) => x !== symbol) : [...watchlist, symbol];
    store(WATCHLIST_KEY, JSON.stringify(next));
    setView((v) => settle({ ...v, copied: false }, next));
  };

  const rows = visible(view, watchlist);
  const selected = pick(rows, view)?.level;

  const [candlesBy, setCandlesBy] = useState<Record<string, Candle[]>>(() =>
    levels[0] ? { [candleKey(levels[0])]: candles } : {},
  );
  const market = selected?.market;
  const timeframe = selected?.timeframe;
  const loaded = selected ? candleKey(selected) in candlesBy : true;
  useEffect(() => {
    if (!market || !timeframe || loaded) return;
    // A failed read leaves the chart empty, the same as while it loads.
    getCandles(market, timeframe)
      .catch(() => [] as Candle[])
      .then((got) => setCandlesBy((all) => ({ ...all, [market + "|" + timeframe]: got })));
  }, [market, timeframe, loaded]);

  const [account, setAccount] = useState<Account | null>(null);
  /** False until Supabase has said whether anyone is signed in. */
  const [authKnown, setAuthKnown] = useState(false);
  /** The markets picked for the daily email. Empty means no email. */
  const [picks, setPicks] = useState<string[]>([]);
  const [settings, setSettings] = useState<EmailSettings>(START_SETTINGS);
  const [emails, setEmails] = useState<EmailStep | null>(null);
  const emailsButton = useRef<HTMLButtonElement>(null);
  /** True once this page has shown the sign-in box, so the next sign-in is a fresh one and not a remembered one. */
  const cameThroughWall = useRef(false);
  // Markets can be saved while emails are switched off: then neither "when" choice is set.
  const emailsOn = picks.length > 0 && (settings.daily || settings.new_levels);
  const [menu, setMenu] = useState(false);
  const accountBox = useRef<HTMLDivElement>(null);

  // The account menu closes on a click anywhere else, and on Escape.
  useEffect(() => {
    if (!menu) return;
    const onDown = (e: PointerEvent) => {
      if (!accountBox.current?.contains(e.target as Node)) setMenu(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenu(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menu]);

  useEffect(
    () =>
      watchAccount((next) => {
        setAccount(next);
        setAuthKnown(true);
        // The link in the daily email ends in ?emails, which opens the dialog.
        const asked = new URLSearchParams(window.location.search).has("emails");
        if (asked) window.history.replaceState(null, "", window.location.pathname);
        if (!next) {
          setPicks([]);
          // Someone who came for the emails still gets the email choices, once they have signed in.
          if (asked) store(EMAILS_PENDING_KEY, "1");
          // Signed out: the sign-in box goes up and stays up. See `wall` below.
          cameThroughWall.current = true;
          setEmails("sign");
          return;
        }
        // Signed in: the sign-in box has done its job. Someone who just came through it and has no
        // markets saved is asked about emails next, with a Skip. A remembered member goes straight to the board.
        const justSignedIn = cameThroughWall.current;
        cameThroughWall.current = false;
        setEmails((now) => (now === "sign" ? null : now));
        const pending = read(EMAILS_PENDING_KEY) === "1";
        if (pending) store(EMAILS_PENDING_KEY, "");
        // Supabase must not be asked anything from inside this report, so the read waits a moment.
        setTimeout(() => {
          Promise.all([getEmailMarkets(), getEmailSettings()])
            .then(([markets, choices]) => {
              setPicks(markets);
              setSettings(choices);
              return markets.length > 0;
            })
            .catch(() => false)
            .then((hasMarkets) => {
              if (asked || pending || (justSignedIn && !hasMarkets)) setEmails("markets");
            });
        }, 0);
      }),
    [],
  );

  // The board is free but needs an account. Until Supabase answers, go by whether this browser
  // remembers a sign-in, so a member's board does not flash blurred on every visit.
  const remembered = useSyncExternalStore(never, hasStoredSession, () => false);
  const signedIn = authKnown ? account !== null : remembered;
  // Without the Supabase values there are no accounts, so there is no wall either.
  const locked = !IS_SAMPLE && !signedIn;
  const wall = locked && authKnown;

  const closeEmails = () => {
    if (wall) return;
    setEmails(null);
    emailsButton.current?.focus();
  };

  const toggleTimeframe = (tf: Timeframe) => {
    const on = view.timeframes.includes(tf);
    if (on && view.timeframes.length === 1) return;
    change({ timeframes: on ? view.timeframes.filter((x) => x !== tf) : [...view.timeframes, tf] });
  };

  const copy = (price: string) => {
    navigator.clipboard?.writeText(price.replace(/,/g, "")).catch(() => {});
    setView((v) => ({ ...v, copied: true }));
  };

  const fresh = status.filter((s) => !s.stale).length;

  return (
    <div className={locked ? "ap locked" : "ap"}>
      <header className="top" inert={locked}>
        <Link className="word" href="/">
          <Logo size={22} />
          <span>BS Liquidity</span>
        </Link>
        <nav className="groups" aria-label="Markets">
          {GROUPS.map(([value, label]) => (
            <button
              type="button"
              key={value}
              className={view.group === value ? "on" : undefined}
              onClick={() => change({ group: value, limit: ROWS_PER_PAGE })}
            >
              {label}
            </button>
          ))}
        </nav>
        <label className="srch">
          <SearchIcon />
          <input
            type="search"
            placeholder="Search market"
            aria-label="Search market"
            value={view.search}
            onChange={(e) => change({ search: e.target.value, limit: ROWS_PER_PAGE })}
          />
        </label>
        <a className="gh" href={GITHUB_URL} target="_blank" rel="noopener">
          GitHub ↗
        </a>
        {/* On made-up data nobody is signed in, but the cog stays so the email settings can still be previewed. */}
        {(account || IS_SAMPLE) && (
          <div className="acct" ref={accountBox}>
            <button type="button" ref={emailsButton} className="cog" aria-label="Settings" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu(!menu)}>
              <CogIcon />
            </button>
            {menu && (
              <div className="amenu" role="menu">
                {account && (
                  <div className="ahead">
                    <Avatar account={account} size={36} />
                    <span>
                      <b>{account.name ?? account.email.split("@")[0]}</b>
                      <small>{account.email}</small>
                    </span>
                  </div>
                )}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenu(false);
                    setEmails("markets");
                  }}
                >
                  Email settings
                  <small>{emailsOn ? `On · ${picks.length} ${picks.length === 1 ? "market" : "markets"}` : "Off"}</small>
                </button>
                {account && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenu(false);
                      // The board hears about it and puts the sign-in box back up.
                      signOut().catch(() => {});
                    }}
                  >
                    Sign out
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </header>

      <div className="tools" inert={locked}>
        <div className="seg">
          {TIMEFRAMES.map((tf) => (
            <button
              type="button"
              key={tf}
              className={view.timeframes.includes(tf) ? "on" : undefined}
              onClick={() => toggleTimeframe(tf)}
            >
              {TF_LABEL[tf]}
            </button>
          ))}
        </div>
        <div className="seg">
          {SIDES.map(([value, label]) => (
            <button
              type="button"
              key={value}
              className={view.side === value ? "on" : undefined}
              onClick={() => change({ side: value })}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="seg">
          {CLOSENESS.map(([value, label]) => (
            <button
              type="button"
              key={value}
              className={view.closeness === value ? "on" : undefined}
              title="How far price is from the level, counted in typical candles of that timeframe"
              onClick={() => change({ closeness: value, limit: ROWS_PER_PAGE })}
            >
              {label}
            </button>
          ))}
        </div>
        <span className="cnt">{rows.length} levels</span>
      </div>

      <div className="main" inert={locked}>
        <section className="tbl">
          {!hintDismissed && (
            <div className="hint">
              Cleanest levels first. Click one to see why.
              <button type="button" aria-label="Dismiss" onClick={() => store(HINT_KEY, "1")}>
                ✕
              </button>
            </div>
          )}
          <div className="hd">
            <span>#</span>
            <span />
            <span />
            <span>Market</span>
            <span>TF</span>
            <span>Side</span>
            <span className="rt">Level</span>
            <span className="rt">Away</span>
            <span>Touches</span>
            <span className="sch">
              Score
              <button
                type="button"
                className="q"
                aria-label="What is the score"
                onClick={() => change({ help: !view.help })}
              >
                ?
              </button>
              {view.help && (
                <div className="help">
                  Higher is cleaner: the touches line up, price swung away between them, there are more of them, and
                  the timeframe is bigger.
                  <br />
                  <a href={GITHUB_URL} target="_blank" rel="noopener">
                    Full scoring rules on GitHub ↗
                  </a>
                </div>
              )}
            </span>
          </div>
          {rows.slice(0, view.limit).map(({ level, also }, i) => {
            const market = marketOf[level.market];
            const id = levelId(level);
            return (
              <div
                key={id}
                className={level === selected ? "r on" : "r"}
                onClick={() => change({ selectedId: id, selectedMarket: null })}
              >
                <span className="rk">{i + 1}</span>
                <Star symbol={market.symbol} on={watchlist.includes(market.symbol)} onToggle={toggleWatch} />
                <MarketIcon symbol={market.symbol} />
                <span className="mk">
                  <b>{market.symbol}</b>
                  {level.state === "tapped" && (
                    <em className="tp" title="Price came back to this level and has not gone past it">
                      tapped
                    </em>
                  )}
                </span>
                <span className="tf">
                  {TF_LABEL[level.timeframe]}
                  {also.length > 0 && <i>+{also.map((tf) => TF_LABEL[tf]).join(" ")}</i>}
                </span>
                <span className={"sd " + sideClass(level)} title={level.side === "high" ? "Equal highs" : "Equal lows"}>{sideText(level)}</span>
                <span className="n">{formatPrice(market, level.price)}</span>
                <span className="n aw">
                  <Units value={inUnits(market, level.price - statusOf[level.market].last_price, "signed")} />
                </span>
                <span className="hits">
                  {Array.from({ length: Math.min(5, level.touches) }, (_, k) => (
                    <i key={k} />
                  ))}
                </span>
                <span className="sc">
                  <Meter value={level.score} />
                  <em>{level.score}</em>
                </span>
              </div>
            );
          })}
          {rows.length === 0 && <div className="empty">Nothing here</div>}
          {rows.length > view.limit && (
            <button type="button" className="more" onClick={() => change({ limit: view.limit + ROWS_PER_PAGE })}>
              Show more
            </button>
          )}
        </section>

        <aside className="pn">
          {selected ? (
            <Detail
              level={selected}
              market={marketOf[selected.market]}
              status={statusOf[selected.market]}
              candles={candlesBy[candleKey(selected)] ?? []}
              copied={view.copied}
              onCopy={copy}
              watched={watchlist.includes(selected.market)}
              onToggleWatch={toggleWatch}
            />
          ) : (
            <div className="empty">Nothing here</div>
          )}
        </aside>
      </div>

      <footer className="status" inert={locked}>
        {IS_SAMPLE ? (
          <span className="upd off">Sample data</span>
        ) : (
          now !== null && <span className={fresh ? "upd" : "upd off"}>{updatedText(status, now)}</span>
        )}
        <span className="cnt">
          {fresh} of {status.length} markets up to date
        </span>
      </footer>

      {(emails || wall) && (
        <Emails
          key={emails ?? "sign"}
          start={emails ?? "sign"}
          wall={wall}
          logo={<Logo size={22} />}
          markets={markets}
          levels={levels}
          status={status}
          starred={watchlist}
          saved={picks}
          savedSettings={settings}
          account={account}
          sample={IS_SAMPLE}
          onSaved={(markets, choices) => {
            setPicks(markets);
            setSettings(choices);
          }}
          onClose={closeEmails}
        />
      )}
    </div>
  );
}
