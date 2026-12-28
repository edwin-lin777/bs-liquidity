import type { Level, Market, MarketStatus, Timeframe } from "@/lib/data";

export const TIMEFRAMES: Timeframe[] = ["15m", "1h", "4h", "1d"];
export const TF_LABEL: Record<Timeframe, string> = { "15m": "15m", "1h": "1H", "4h": "4H", "1d": "1D" };
const TF_TRADINGVIEW: Record<Timeframe, string> = { "15m": "15", "1h": "60", "4h": "240", "1d": "D" };
const UNIT_LETTER: Record<string, string> = { pips: "p", handles: "h", ticks: "t", dollars: "$" };

export const GROUPS: [string, string][] = [
  ["All", "All"],
  ["Watch", "★ Watchlist"],
  ["Forex", "Forex"],
  ["Crosses", "Crosses"],
  ["Indices", "Indices"],
  ["Commodities", "Commodities"],
  ["Crypto", "Crypto"],
];

export const GROUP_UNITS: [string, string][] = [
  ["Forex", "pips"],
  ["Crosses", "pips"],
  ["Indices", "handles"],
  ["Commodities", "ticks"],
  ["Crypto", "dollars"],
];

type ScorePart = "score_tightness" | "score_rejection" | "score_touches" | "score_timeframe";

export const SCORE_PARTS: [ScorePart, string][] = [
  ["score_tightness", "Lines up"],
  ["score_rejection", "Clear swings"],
  ["score_touches", "Touches"],
  ["score_timeframe", "Timeframe"],
];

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
    return Math.abs(level.price - s.last_price) / s.atr_1h;
  };
  return [...levels].sort((x, y) => y.score - x.score || near(x) - near(y));
}

export function formatPrice(market: Market, price: number) {
  if (market.price_step) price = Math.round(price / market.price_step) * market.price_step;
  return price.toLocaleString("en-US", {
    minimumFractionDigits: market.decimals,
    maximumFractionDigits: market.decimals,
  });
}

export function formatUnits(market: Market, units: number) {
  const size = Math.abs(units);
  const text = size >= 100 ? Math.round(size).toLocaleString("en-US") : size.toFixed(1);
  const letter = UNIT_LETTER[market.unit];
  return letter === "$" ? "$" + text : text + letter;
}

/** Signed distance from the current price to the level, in the market's unit. */
export function formatAway(market: Market, level: Level, status: MarketStatus) {
  const units = (level.price - status.last_price) / market.unit_size;
  return (units >= 0 ? "+" : "−") + formatUnits(market, units);
}

export function formatAge(level: Level, status: MarketStatus) {
  const seconds = (Date.parse(status.last_good_update) - Date.parse(level.first_touch)) / 1000;
  return seconds >= 86400
    ? Math.round(seconds / 86400) + "d"
    : Math.max(1, Math.round(seconds / 3600)) + "h";
}

export const sideText = (level: Level) => (level.side === "high" ? "▲ EQH" : "▼ EQL");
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
    spread < 0.05 ? "at the same price" : "within " + formatUnits(market, spread) + " of each other";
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
