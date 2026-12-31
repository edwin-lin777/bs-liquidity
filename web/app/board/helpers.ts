import type { Level, Market, MarketStatus, Timeframe } from "@/lib/data";

export const TIMEFRAMES: Timeframe[] = ["15m", "1h", "4h", "1d", "1w"];
export const TF_LABEL: Record<Timeframe, string> = { "15m": "15m", "1h": "1H", "4h": "4H", "1d": "1D", "1w": "1W" };
const TF_TRADINGVIEW: Record<Timeframe, string> = { "15m": "15", "1h": "60", "4h": "240", "1d": "D", "1w": "W" };

export const GROUPS: [string, string][] = [
  ["All", "All"],
  ["Watch", "★ Watchlist"],
  ["Forex", "Forex"],
  ["Crosses", "Crosses"],
  ["Indices", "Indices"],
  ["Commodities", "Commodities"],
  ["Crypto", "Crypto"],
];

type ScorePart = "score_tightness" | "score_rejection" | "score_touches" | "score_timeframe";

export const SCORE_PARTS: [ScorePart, string][] = [
  ["score_tightness", "Lines up"],
  ["score_rejection", "Clear swings"],
  ["score_touches", "Touches"],
  ["score_timeframe", "Timeframe"],
];

export type Closeness = "any" | "super" | "kinda" | "far";

export const CLOSENESS: [Closeness, string][] = [
  ["any", "Any distance"],
  ["super", "Super close"],
  ["kinda", "Kinda close"],
  ["far", "Far"],
];

// Distances are counted in typical candles of the level's own timeframe, so "close" means
// close for someone trading that timeframe, whatever it is in pips.
const SUPER_CLOSE_CANDLES = 3;
const KINDA_CLOSE_CANDLES = 10;
// The ± is this share of a typical candle. The same number as TOLERANCE_MULTIPLIER in job/scan.py.
const TOLERANCE_SHARE = 0.2;

/** How far price is from a level, in typical candles of the level's own timeframe. */
export function candlesAway(level: Level, status: MarketStatus) {
  const typicalCandle = level.tolerance / TOLERANCE_SHARE;
  return typicalCandle ? Math.abs(level.price - status.last_price) / typicalCandle : 0;
}

/** Kinda close includes the super close ones. Far is everything beyond kinda close. */
export function isThisClose(candles: number, wanted: Closeness) {
  if (wanted === "super") return candles <= SUPER_CLOSE_CANDLES;
  if (wanted === "kinda") return candles <= KINDA_CLOSE_CANDLES;
  if (wanted === "far") return candles > KINDA_CLOSE_CANDLES;
  return true;
}

export const levelId = (level: Level) =>
  [level.market, level.timeframe, level.side, level.first_touch].join("|");

export function byKey<T, K extends keyof T>(rows: T[], key: K) {
  return Object.fromEntries(rows.map((row) => [row[key], row])) as Record<string, T>;
}

/** Highest score first. Ties go to the level nearer to price, measured in 1H ATRs. */
export function rankLevels(levels: Level[], status: MarketStatus[]) {
  const statusOf = byKey(status, "market");
  const near = (level: Level) => {
    const s = statusOf[level.market];
    // Without a 1H ATR yet, ties keep the order they came in.
    return s && s.atr_1h ? Math.abs(level.price - s.last_price) / s.atr_1h : 0;
  };
  return [...levels].sort((x, y) => y.score - x.score || near(x) - near(y));
}

export type Row = { level: Level; also: Timeframe[] };

/** The same level found on two timeframes is shown once, on its best timeframe, with the others named. */
export function mergeTimeframes(levels: Level[], marketOf: Record<string, Market>) {
  const seen = new Map<string, Row>();
  const rows: Row[] = [];
  for (const level of levels) {
    const key = [level.market, level.side, formatPrice(marketOf[level.market], level.price)].join("|");
    const first = seen.get(key);
    if (first) {
      if (first.level.timeframe !== level.timeframe && !first.also.includes(level.timeframe)) {
        first.also.push(level.timeframe);
      }
      continue;
    }
    const row = { level, also: [] };
    seen.set(key, row);
    rows.push(row);
  }
  return rows;
}

export function formatPrice(market: Market, price: number) {
  return price.toLocaleString("en-US", {
    minimumFractionDigits: market.decimals,
    maximumFractionDigits: market.decimals,
  });
}

const amount = (units: number) => {
  const size = Math.abs(units);
  return size >= 100 ? Math.round(size).toLocaleString("en-US") : size.toFixed(1);
};

/** A distance in the market's unit, as a number and the unit's name. Dollars get a $ and no name. */
export function inUnits(market: Market, distance: number, sign: "signed" | "plusminus") {
  const units = distance / market.unit_size;
  const lead = sign === "plusminus" ? "±" : units >= 0 ? "+" : "−";
  return market.unit === "dollars"
    ? { text: lead + "$" + amount(units), unit: "" }
    : { text: lead + amount(units), unit: market.unit };
}

export function formatAge(level: Level, status: MarketStatus) {
  const seconds = (Date.parse(status.last_good_update) - Date.parse(level.first_touch)) / 1000;
  const days = seconds / 86400;
  if (days >= 730) return Math.round(days / 365) + "y";
  if (days >= 60) return Math.round(days / 30) + "mo";
  if (days >= 1) return Math.round(days) + "d";
  return Math.max(1, Math.round(seconds / 3600)) + "h";
}

/** "Updated 4 min ago", from the newest good update across all markets. */
export function updatedText(status: MarketStatus[], now: number) {
  const newest = Math.max(...status.map((s) => Date.parse(s.last_good_update)).filter((t) => !Number.isNaN(t)));
  if (!Number.isFinite(newest)) return "No update yet";
  const minutes = Math.max(0, Math.round((now - newest) / 60000));
  if (minutes < 1) return "Updated just now";
  if (minutes < 60) return `Updated ${minutes} min ago`;
  if (minutes < 60 * 48) return `Updated ${Math.round(minutes / 60)} h ago`;
  return `Updated ${Math.round(minutes / 1440)} days ago`;
}

export const sideText = (level: Level) => (level.side === "high" ? "EQH" : "EQL");
export const sideClass = (level: Level) => (level.side === "high" ? "hi" : "lo");

export function reason(market: Market, level: Level) {
  const swings =
    level.score_rejection >= 70
      ? "clear swings between them"
      : level.score_rejection >= 40
        ? "some movement between them"
        : "little movement between them";
  const spread = level.spread / market.unit_size;
  const lineUp =
    spread < 0.05 ? "at the same price" : `within ${amount(spread)} ${market.unit} of each other`;
  return `${level.touches} touches ${lineUp}, ${swings}, on the ${TF_LABEL[level.timeframe]}.`;
}

export function tradingViewUrl(market: Market, timeframe: Timeframe) {
  return (
    "https://www.tradingview.com/chart/?symbol=" +
    encodeURIComponent(market.tradingview_symbol) +
    "&interval=" +
    TF_TRADINGVIEW[timeframe]
  );
}
