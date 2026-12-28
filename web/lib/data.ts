export type Timeframe = "15m" | "1h" | "4h" | "1d";
export type Side = "high" | "low";
export type LevelState = "untouched" | "tapped" | "swept" | "broken";

export type Market = {
  symbol: string;
  name: string;
  market_group: string;
  tradingview_symbol: string;
  unit: string;
  decimals: number;
  // Not in the markets table yet. The board needs both to show Away and round prices.
  unit_size: number;
  price_step: number;
};

export type MarketStatus = {
  market: string;
  last_price: number;
  atr_1h: number;
  tolerance: number;
  last_good_update: string;
  stale: boolean;
};

export type Level = {
  market: string;
  timeframe: Timeframe;
  side: Side;
  price: number;
  touches: number;
  first_touch: string;
  last_touch: string;
  state: LevelState;
  score: number;
  score_touches: number;
  score_tightness: number;
  score_timeframe: number;
  score_rejection: number;
  tolerance: number;
  // Not in the levels plan yet. The chart circles every touch and the reason line needs the spread.
  touch_times: string[];
  touch_prices: number[];
  spread: number;
};

export type Candle = {
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
};

// Swap "./sample" for "./supabase" once the script fills the tables.
export { getCandles, getLevels, getMarkets, getMarketStatus } from "./sample";
