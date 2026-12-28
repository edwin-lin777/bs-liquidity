"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getCandles } from "@/lib/data";
import type { Candle, Level, Market, MarketStatus, Side, Timeframe } from "@/lib/data";
import {
  GROUPS,
  GROUP_UNITS,
  SCORE_PARTS,
  TF_LABEL,
  TIMEFRAMES,
  byKey,
  formatAge,
  formatAway,
  formatPrice,
  formatUnits,
  levelId,
  reason,
  sideClass,
  sideText,
  tradingViewUrl,
} from "./helpers";
import { HINT_KEY, WATCHLIST_KEY, store, useStored, useStoredList } from "./stored";

const GITHUB_URL = "https://github.com/edwin-lin777/bs-liquidity";
const ROWS_PER_PAGE = 12;

function Logo({ size }: { size: number }) {
  const drop = "M24 2.7C20.5 13.2 10 21.6 10 30.7A14 14 0 0 0 38 30.7C38 21.6 27.5 13.2 24 2.7Z";
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
      <defs>
        <clipPath id="logo-drop">
          <path d={drop} />
        </clipPath>
      </defs>
      <path
        d="M24 17.5C21 11.5 13 7.5 4.5 8.5C7 16.5 14 22.5 20.5 24C20.5 28.5 19 32.5 16.5 36H31.5C29 32.5 27.5 28.5 27.5 24C34 22.5 41 16.5 43.5 8.5C35 7.5 27 11.5 24 17.5ZM16.5 36H31.5L32 42H16Z"
        fill="#1c2024"
        stroke="#1c2024"
        strokeWidth="1.6"
        strokeLinejoin="round"
        transform="translate(24 36) scale(.42) rotate(-12) translate(-24 -36)"
      />
      <rect x="0" y="34.5" width="48" height="14" fill="#0090ff" clipPath="url(#logo-drop)" />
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

function Bar({ value }: { value: number }) {
  return (
    <span className="bar">
      <i style={{ width: value + "%" }} />
    </span>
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
  const touches = level.touch_times.map((t) => indexOf.get(Date.parse(t)) ?? -1);
  const first = Math.max(0, touches[0]);

  const k0 = Math.max(0, Math.min(first - 8, c.length - 70), c.length - 200);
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
      aria-label={`${market.symbol} ${TF_LABEL[level.timeframe]} ${sideText(level)}`}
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
            cy={Y(level.touch_prices[i]).toFixed(1)}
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
    <div className="card det">
      <div className="dh">
        <b>{market.symbol}</b>
        <span className="tf">{TF_LABEL[level.timeframe]}</span>
        <span className={"pl " + sideClass(level)}>{sideText(level)}</span>
        <span className="sp" />
        <Star symbol={market.symbol} on={watched} onToggle={onToggleWatch} />
      </div>
      <div className="ch">
        <Chart level={level} market={market} candles={candles} width={394} height={220} />
      </div>
      <div className="kv">
        <div>
          <small>Away</small>
          <b>{formatAway(market, level, status)}</b>
        </div>
        <div>
          <small>Touches</small>
          <b>{level.touches}</b>
        </div>
        <div>
          <small>Age</small>
          <b>{formatAge(level, status)}</b>
        </div>
      </div>
      <div className="mt">
        <span>{market.symbol} equal within</span>
        <em>±{formatUnits(market, level.tolerance / market.unit_size)}</em>
        <span className="ma on">Auto</span>
      </div>
      <p className="why">
        <b>Score {level.score}.</b> {reason(market, level)}
      </p>
      <div className="parts">
        {SCORE_PARTS.map(([key, label]) => (
          <div key={key}>
            <span>{label}</span>
            <Bar value={level[key]} />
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
    </div>
  );
}

/** The auto ± each group is using, lowest to highest. Read-only: v1 has no custom ±. */
function Tolerances({ markets, status, onDone }: { markets: Market[]; status: MarketStatus[]; onDone: () => void }) {
  const statusOf = byKey(status, "market");
  return (
    <div className="pop">
      <div className="ph">
        <b>Equal within</b>
      </div>
      {GROUP_UNITS.map(([group, unit]) => {
        const values = markets
          .filter((m) => m.market_group === group)
          .map((m) => Number((statusOf[m.symbol].tolerance / m.unit_size).toFixed(1)))
          .sort((a, b) => a - b);
        if (!values.length) return null;
        const low = values[0];
        const high = values[values.length - 1];
        return (
          <div className="pr2" key={group}>
            <span>{group}</span>
            <em className="au">± {low === high ? low : low + " to " + high}</em>
            <small>{unit}</small>
          </div>
        );
      })}
      <button type="button" className="done" onClick={onDone}>
        Done
      </button>
    </div>
  );
}

type View = {
  group: string;
  timeframes: Timeframe[];
  side: Side | "both";
  search: string;
  limit: number;
  help: boolean;
  tolerances: boolean;
  copied: boolean;
  selectedId: string | null;
  selectedMarket: string | null;
};

const SIDES: [Side | "both", string][] = [
  ["both", "Both"],
  ["high", "▲ Highs"],
  ["low", "▼ Lows"],
];

// If a filter hides the selected level, move to another level of the same market, else to the top row.
function pick(list: Level[], view: View) {
  return (
    list.find((x) => levelId(x) === view.selectedId) ??
    list.find((x) => x.market === view.selectedMarket) ??
    list[0]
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

  const visible = (view: View, watched: string[]) => {
    const search = view.search.trim().toUpperCase();
    return levels.filter((level) => {
      const market = marketOf[level.market];
      const inGroup =
        view.group === "All" ||
        (view.group === "Watch" ? watched.includes(market.symbol) : market.market_group === view.group);
      return (
        inGroup &&
        market.symbol.includes(search) &&
        view.timeframes.includes(level.timeframe) &&
        (view.side === "both" || level.side === view.side)
      );
    });
  };

  const settle = (view: View, watched: string[]): View => {
    const level = pick(visible(view, watched), view);
    return { ...view, selectedId: level ? levelId(level) : null, selectedMarket: level ? level.market : null };
  };

  const [view, setView] = useState<View>(() =>
    settle(
      {
        group: "All",
        timeframes: TIMEFRAMES,
        side: "both",
        search: "",
        limit: ROWS_PER_PAGE,
        help: false,
        tolerances: false,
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

  const list = visible(view, watchlist);
  const selected = pick(list, view);

  const [candlesBy, setCandlesBy] = useState<Record<string, Candle[]>>(() =>
    levels[0] ? { [candleKey(levels[0])]: candles } : {},
  );
  const market = selected?.market;
  const timeframe = selected?.timeframe;
  const loaded = selected ? candleKey(selected) in candlesBy : true;
  useEffect(() => {
    if (!market || !timeframe || loaded) return;
    getCandles(market, timeframe).then((rows) =>
      setCandlesBy((all) => ({ ...all, [market + "|" + timeframe]: rows })),
    );
  }, [market, timeframe, loaded]);

  const toggleTimeframe = (tf: Timeframe) => {
    const on = view.timeframes.includes(tf);
    if (on && view.timeframes.length === 1) return;
    change({ timeframes: on ? view.timeframes.filter((x) => x !== tf) : [...view.timeframes, tf] });
  };

  const copy = (price: string) => {
    navigator.clipboard?.writeText(price.replace(/,/g, "")).catch(() => {});
    setView((v) => ({ ...v, copied: true }));
  };

  return (
    <div className="ap">
      <header className="tb">
        <Link className="word" href="/">
          <Logo size={28} />
          <span>BS Liquidity</span>
        </Link>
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
      </header>

      <div className="ctl">
        <div className="tabs">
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
        </div>
        <div className="row2">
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
          <div className="tolw">
            <button
              type="button"
              className={view.tolerances ? "tolb on" : "tolb"}
              onClick={() => change({ tolerances: !view.tolerances })}
            >
              ± Auto
            </button>
            {view.tolerances && (
              <Tolerances markets={markets} status={status} onDone={() => change({ tolerances: false })} />
            )}
          </div>
          <span className="cnt">{list.length} levels</span>
        </div>
      </div>

      <div className="body">
        <div className="la">
          <div className="card list">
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
              <span>Market</span>
              <span>TF</span>
              <span>Side</span>
              <span className="rt">Level</span>
              <span className="rt">Away</span>
              <span>Hits</span>
              <span>
                Score
                <button
                  type="button"
                  className="q"
                  aria-label="What is the score"
                  onClick={() => change({ help: !view.help })}
                >
                  ?
                </button>
              </span>
            </div>
            {view.help && (
              <div className="help">
                Higher is cleaner: the touches line up, price swung away between them, there are more of them, and the
                timeframe is bigger.
                <br />
                <a href={GITHUB_URL} target="_blank" rel="noopener">
                  Full scoring rules on GitHub ↗
                </a>
              </div>
            )}
            {list.slice(0, view.limit).map((level, i) => {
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
                  <b>{market.symbol}</b>
                  <span className="tf">{TF_LABEL[level.timeframe]}</span>
                  <span className={"pl " + sideClass(level)}>{sideText(level)}</span>
                  <span className="n">{formatPrice(market, level.price)}</span>
                  <span className="n d">{formatAway(market, level, statusOf[level.market])}</span>
                  <span className="dots">
                    {Array.from({ length: Math.min(5, level.touches) }, (_, k) => (
                      <i key={k} />
                    ))}
                  </span>
                  <span className="sc">
                    <Bar value={level.score} />
                    <em>{level.score}</em>
                  </span>
                </div>
              );
            })}
            {list.length === 0 && <div className="empty">Nothing here</div>}
            {list.length > view.limit && (
              <button type="button" className="more" onClick={() => change({ limit: view.limit + ROWS_PER_PAGE })}>
                Show more
              </button>
            )}
          </div>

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
            <div className="card det empty">Nothing here</div>
          )}
        </div>
      </div>
    </div>
  );
}
