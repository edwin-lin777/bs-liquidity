// Temporary. Simulated markets, returned in the shape of the Supabase tables, so the
// board can be built and looked at before it reads real levels. The level rules here
// follow PLAN.md as of 2026-12-30, but the script in job/ is the real thing.
import type { Candle, Level, LevelState, Market, MarketStatus, Side, Timeframe } from "./data";

export const IS_SAMPLE = true;

type Bar = { t: number; o: number; h: number; l: number; c: number };
type Series = { c: Bar[]; atr: number[] };
type Group = { t: number[]; p: number[]; max: number; min: number };
type Found = { touches: number[]; tp: number[]; price: number; spread: number; rej: number; state: LevelState };

const TFS: { id: Timeframe; sec: number; keep: number; weight: number }[] = [
  { id: "15m", sec: 900, keep: 240, weight: 40 },
  { id: "1h", sec: 3600, keep: 240, weight: 60 },
  { id: "4h", sec: 14400, keep: 240, weight: 80 },
  { id: "1d", sec: 86400, keep: 150, weight: 100 },
  { id: "1w", sec: 604800, keep: 200, weight: 100 },
];

// symbol, name, group, price, daily move, unit size, decimals, price step, TradingView symbol, unit
const INS: [string, string, string, number, number, number, number, number, string, string][] = [
  ["EURUSD", "Euro / US Dollar", "Forex", 1.0842, 0.005, 0.0001, 5, 0, "OANDA:EURUSD", "pips"],
  ["GBPUSD", "British Pound / US Dollar", "Forex", 1.2965, 0.0055, 0.0001, 5, 0, "OANDA:GBPUSD", "pips"],
  ["USDJPY", "US Dollar / Japanese Yen", "Forex", 151.42, 0.006, 0.01, 3, 0, "OANDA:USDJPY", "pips"],
  ["USDCHF", "US Dollar / Swiss Franc", "Forex", 0.8813, 0.005, 0.0001, 5, 0, "OANDA:USDCHF", "pips"],
  ["AUDUSD", "Australian Dollar / US Dollar", "Forex", 0.6571, 0.006, 0.0001, 5, 0, "OANDA:AUDUSD", "pips"],
  ["USDCAD", "US Dollar / Canadian Dollar", "Forex", 1.3874, 0.004, 0.0001, 5, 0, "OANDA:USDCAD", "pips"],
  ["NZDUSD", "New Zealand Dollar / US Dollar", "Forex", 0.5968, 0.0065, 0.0001, 5, 0, "OANDA:NZDUSD", "pips"],
  ["EURGBP", "Euro / British Pound", "Crosses", 0.8362, 0.0035, 0.0001, 5, 0, "OANDA:EURGBP", "pips"],
  ["EURJPY", "Euro / Japanese Yen", "Crosses", 164.18, 0.0065, 0.01, 3, 0, "OANDA:EURJPY", "pips"],
  ["GBPJPY", "British Pound / Japanese Yen", "Crosses", 196.3, 0.0075, 0.01, 3, 0, "OANDA:GBPJPY", "pips"],
  ["AUDJPY", "Australian Dollar / Japanese Yen", "Crosses", 99.5, 0.0075, 0.01, 3, 0, "OANDA:AUDJPY", "pips"],
  ["EURAUD", "Euro / Australian Dollar", "Crosses", 1.6498, 0.0055, 0.0001, 5, 0, "OANDA:EURAUD", "pips"],
  ["CADJPY", "Canadian Dollar / Japanese Yen", "Crosses", 109.1, 0.0065, 0.01, 3, 0, "OANDA:CADJPY", "pips"],
  ["NQ", "Nasdaq 100", "Indices", 20850, 0.012, 1, 2, 0.25, "CME_MINI:NQ1!", "handles"],
  ["ES", "S&P 500", "Indices", 5862, 0.009, 1, 2, 0.25, "CME_MINI:ES1!", "handles"],
  ["YM", "Dow Jones", "Indices", 42410, 0.008, 1, 0, 1, "CBOT_MINI:YM1!", "handles"],
  ["RTY", "Russell 2000", "Indices", 2230, 0.013, 1, 1, 0.1, "CME_MINI:RTY1!", "handles"],
  ["FDAX", "DAX", "Indices", 19480, 0.01, 1, 1, 0.5, "EUREX:FDAX1!", "handles"],
  ["GC", "Gold", "Commodities", 2738.5, 0.009, 1, 1, 0.1, "COMEX:GC1!", "ticks"],
  ["SI", "Silver", "Commodities", 33.6, 0.016, 0.1, 2, 0.005, "COMEX:SI1!", "ticks"],
  ["CL", "Crude Oil", "Commodities", 71.4, 0.02, 0.1, 2, 0.01, "NYMEX:CL1!", "ticks"],
  ["NG", "Natural Gas", "Commodities", 2.84, 0.03, 0.01, 3, 0.001, "NYMEX:NG1!", "ticks"],
  ["BTC", "Bitcoin", "Crypto", 67400, 0.028, 1, 0, 1, "BINANCE:BTCUSDT", "dollars"],
  ["ETH", "Ethereum", "Crypto", 2510, 0.034, 1, 1, 0.1, "BINANCE:ETHUSDT", "dollars"],
  ["SOL", "Solana", "Crypto", 168.2, 0.045, 0.1, 2, 0.01, "BINANCE:SOLUSDT", "dollars"],
];

// The moment the sample pretends is "now", in seconds.
const NOW = Math.floor(Date.UTC(2026, 11, 30, 18, 30) / 1000 / 900) * 900;

const iso = (seconds: number) => new Date(seconds * 1000).toISOString();

function rng(seed: number) {
  let a = seed >>> 0;
  const u = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return () => Math.sqrt(-2 * Math.log(u() + 1e-12)) * Math.cos(2 * Math.PI * u());
}

function aggregate(b15: Bar[], sec: number) {
  const out: Bar[] = [];
  for (const b of b15) {
    const t = Math.floor(b.t / sec) * sec;
    const last = out[out.length - 1];
    if (last && last.t === t) {
      last.h = Math.max(last.h, b.h);
      last.l = Math.min(last.l, b.l);
      last.c = b.c;
    } else out.push({ t, o: b.o, h: b.h, l: b.l, c: b.c });
  }
  return out;
}

function atrOf(c: Bar[], len = 14) {
  const out: number[] = [];
  let tot = 0;
  for (let i = 0; i < c.length; i++) {
    const k = c[i];
    const tr = i === 0 ? k.h - k.l : Math.max(k.h - k.l, Math.abs(k.h - c[i - 1].c), Math.abs(k.l - c[i - 1].c));
    if (i < len) {
      tot += tr;
      out.push(tot / (i + 1));
    } else out.push((out[i - 1] * (len - 1) + tr) / len);
  }
  return out;
}

function gen(px: number, vol: number, seed: number) {
  const g = rng(seed);
  const sig = vol / Math.sqrt(96);
  const n = 150 * 96 + 64;
  const bars: Bar[] = [];
  let y = 0;
  for (let k = 0; k < n; k++) {
    const pts = [y];
    for (let s = 0; s < 4; s++) {
      y = y * (1 - 0.004 / 4) + (sig / 2) * g();
      pts.push(y);
    }
    const wk = sig * 0.18;
    const h = Math.max(...pts) + Math.abs(g()) * wk;
    const l = Math.min(...pts) - Math.abs(g()) * wk;
    bars.push({ t: NOW - (n - 1 - k) * 900, o: pts[0], h, l, c: y });
  }
  const toPx = (v: number) => px * Math.exp(v - y);
  const b15 = bars.map((b) => ({ t: b.t, o: toPx(b.o), h: toPx(b.h), l: toPx(b.l), c: toPx(b.c) }));
  const series = {} as Record<Timeframe, Series>;
  for (const tf of TFS) {
    if (tf.id === "1w") continue;
    const c = aggregate(b15, tf.sec).slice(-tf.keep);
    series[tf.id] = { c, atr: atrOf(c) };
  }

  // Weekly gets its own slower walk, about four years long, ending on the same price.
  const gw = rng(seed + 31);
  const days = 1000;
  const daily: Omit<Bar, "t">[] = [];
  let z = 0;
  for (let k = 0; k < days; k++) {
    const pts = [z];
    for (let s = 0; s < 8; s++) {
      z = z * (1 - 0.03 / 8) + (vol / Math.sqrt(8)) * gw();
      pts.push(z);
    }
    const h = Math.max(...pts) + Math.abs(gw()) * vol * 0.15;
    const l = Math.min(...pts) - Math.abs(gw()) * vol * 0.15;
    daily.push({ o: pts[0], h, l, c: z });
  }
  const wPx = (v: number) => px * Math.exp(v - z);
  const lastWeek = Math.floor(NOW / 604800) * 604800;
  const weeks: Bar[] = [];
  for (let k = 0; k < days; k += 5) {
    const d = daily.slice(k, k + 5);
    weeks.push({
      t: lastWeek - (days / 5 - 1 - k / 5) * 604800,
      o: wPx(d[0].o),
      h: wPx(Math.max(...d.map((x) => x.h))),
      l: wPx(Math.min(...d.map((x) => x.l))),
      c: wPx(d[4].c),
    });
  }
  series["1w"] = { c: weeks, atr: atrOf(weeks) };
  return series;
}

/** Equal highs. Lows reuse this on candles flipped upside down. */
function findLevels(c: Bar[], atr: number[], tolAbs: number) {
  const N = 2;
  const GAP = 4;
  const last = c.length - 2;
  const groups: Group[] = [];
  for (let i = N; i <= last - N; i++) {
    const h = c[i].h;
    let ok = true;
    for (let k = i - N; k < i && ok; k++) if (!(h > c[k].h)) ok = false;
    for (let k = i + 1; k <= i + N && ok; k++) if (!(h >= c[k].h)) ok = false;
    if (!ok) continue;
    let best: Group | null = null;
    for (const g of groups) {
      const lt = g.t[g.t.length - 1];
      if (i - lt < GAP || Math.max(g.max, h) - Math.min(g.min, h) > tolAbs) continue;
      let between = -Infinity;
      for (let k = lt + 1; k < i; k++) if (c[k].h > between) between = c[k].h;
      if (between > Math.max(g.max, h)) continue;
      if (!best || Math.abs(g.max - h) < Math.abs(best.max - h)) best = g;
    }
    if (best) {
      best.t.push(i);
      best.p.push(h);
      best.max = Math.max(best.max, h);
      best.min = Math.min(best.min, h);
    } else groups.push({ t: [i], p: [h], max: h, min: h });
  }

  const out: Found[] = [];
  for (const g of groups) {
    if (g.t.length < 2) continue;
    const lt = g.t[g.t.length - 1];
    // Swept and broken levels come off the board. Tapped ones stay.
    let state: LevelState = "untouched";
    let away = false;
    let gone = false;
    for (let j = lt + 1; j < c.length; j++) {
      if (c[j].h > g.max) {
        gone = true;
        break;
      }
      if (state === "untouched") {
        if (c[j].h < g.max - tolAbs) away = true;
        else if (away) state = "tapped";
      }
    }
    if (gone) continue;
    let rej = 0;
    for (let q = 1; q < g.t.length; q++) {
      let mn = Infinity;
      for (let k = g.t[q - 1] + 1; k < g.t[q]; k++) mn = Math.min(mn, c[k].l);
      rej += (g.max - mn) / atr[g.t[q]];
    }
    out.push({ touches: g.t, tp: g.p, price: g.max, spread: g.max - g.min, rej: rej / (g.t.length - 1), state });
  }
  return out;
}

const TOUCH_PTS: Record<number, number> = { 2: 45, 3: 72, 4: 88 };

function score(n: number, spread: number, tolAbs: number, weight: number, rej: number) {
  const touch = n >= 5 ? 100 : TOUCH_PTS[n];
  const tight = Math.round(100 * Math.max(0, 1 - spread / tolAbs));
  const swings = Math.round(100 * Math.min(1, rej / 2.5));
  const total = Math.round(touch * 0.35 + tight * 0.25 + weight * 0.2 + swings * 0.2);
  return { touch, tight, swings, total };
}

const tidy = (u: number) =>
  u >= 20 ? Math.round(u / 5) * 5 : u >= 5 ? Math.round(u) : Math.max(1, Math.round(u * 2) / 2);

type Tables = {
  markets: Market[];
  status: MarketStatus[];
  levels: Level[];
  candles: Map<string, Candle[]>;
};

function build(): Tables {
  const tables: Tables = { markets: [], status: [], levels: [], candles: new Map() };
  INS.forEach(([symbol, name, group, px, vol, unitSize, decimals, step, tv, unit], i) => {
    const series = gen(px, vol, 9173 + i * 7919);
    const h1 = series["1h"];
    // Real prices sit on the market's price step. The simulated ones are snapped to it here.
    const snap = (v: number) => (step ? Math.round(v / step) * step : v);

    tables.markets.push({ symbol, name, market_group: group, tradingview_symbol: tv, unit, decimals, unit_size: unitSize });
    tables.status.push({
      market: symbol,
      last_price: snap(h1.c[h1.c.length - 1].c),
      atr_1h: h1.atr[h1.atr.length - 1],
      last_good_update: iso(NOW),
      stale: false,
    });

    for (const tf of TFS) {
      const { c, atr } = series[tf.id];
      tables.candles.set(
        symbol + "|" + tf.id,
        c.map((b) => ({ time: iso(b.t), open: b.o, high: b.h, low: b.l, close: b.c })),
      );

      // The ± is 0.2 x the ATR of the level's own timeframe, in tidy units.
      const tolAbs = tidy((0.2 * atr[atr.length - 1]) / unitSize) * unitSize;
      const flipped = c.map((k) => ({ t: k.t, o: -k.o, h: -k.l, l: -k.h, c: -k.c }));
      const found: [Side, Found][] = [
        ...findLevels(c, atr, tolAbs).map((x): [Side, Found] => ["high", x]),
        ...findLevels(flipped, atr, tolAbs).map((x): [Side, Found] => [
          "low",
          { ...x, price: -x.price, tp: x.tp.map((v) => -v) },
        ]),
      ];
      for (const [side, x] of found) {
        const n = x.touches.length;
        const s = score(n, x.spread, tolAbs, tf.weight, x.rej);
        tables.levels.push({
          market: symbol,
          timeframe: tf.id,
          side,
          first_touch: iso(c[x.touches[0]].t),
          last_touch: iso(c[x.touches[n - 1]].t),
          price: snap(x.price),
          touches: n,
          touch_points: x.touches.map((k, j) => ({ time: iso(c[k].t), price: x.tp[j] })),
          spread: x.spread,
          tolerance: tolAbs,
          state: x.state,
          score: s.total,
          score_touches: s.touch,
          score_tightness: s.tight,
          score_timeframe: tf.weight,
          score_rejection: s.swings,
        });
      }
    }
  });
  return tables;
}

let built: Tables | null = null;
const tables = () => (built ??= build());

// Async because the Supabase versions will be.
export async function getMarkets(): Promise<Market[]> {
  return tables().markets;
}

export async function getMarketStatus(): Promise<MarketStatus[]> {
  return tables().status;
}

export async function getLevels(): Promise<Level[]> {
  return tables().levels;
}

export async function getCandles(market: string, timeframe: Timeframe): Promise<Candle[]> {
  return tables().candles.get(market + "|" + timeframe) ?? [];
}
