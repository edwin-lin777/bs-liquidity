import * as sample from "./sample";
import * as supabase from "./supabase";

// Row shapes, named as in the Supabase tables (supabase/migrations).

export type Timeframe = "15m" | "1h" | "4h" | "1d" | "1w";
export type Side = "high" | "low";
export type LevelState = "untouched" | "tapped" | "swept" | "broken";

export type Market = {
  symbol: string;
  name: string;
  market_group: string;
  tradingview_symbol: string;
  unit: string;
  decimals: number;
  unit_size: number;
};

export type MarketStatus = {
  market: string;
  last_price: number;
  atr_1h: number;
  last_good_update: string;
  stale: boolean;
};

export type Level = {
  market: string;
  timeframe: Timeframe;
  side: Side;
  first_touch: string;
  last_touch: string;
  price: number;
  touches: number;
  touch_points: { time: string; price: number }[];
  spread: number;
  tolerance: number;
  state: LevelState;
  score: number;
  score_touches: number;
  score_tightness: number;
  score_timeframe: number;
  score_rejection: number;
};

export type Candle = {
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
};

// The real tables once the two Supabase values are set. Until then made-up levels, and the board says so.
// getLevels returns only what the board lists: active levels that are untouched or tapped.
const source = supabase.IS_SET_UP ? supabase : sample;
export const IS_SAMPLE = !supabase.IS_SET_UP;
export const { getCandles, getLevels, getMarkets, getMarketStatus } = source;
