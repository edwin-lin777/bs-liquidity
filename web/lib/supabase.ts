import { createClient } from "@supabase/supabase-js";
import type { Candle, Level, Market, MarketStatus, Timeframe } from "./data";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** False until web/.env.local, or Vercel, holds the project URL and the publishable key. */
export const IS_SET_UP = Boolean(url && key);

const inBrowser = typeof window !== "undefined";

// The publishable key can only do what the tables allow a visitor or a signed-in user. The secret key never goes in web/.
// A sign-in is remembered in the browser. The server never signs in, it only reads.
export const db =
  url && key
    ? createClient(url, key, { auth: { persistSession: inBrowser, autoRefreshToken: inBrowser, detectSessionInUrl: inBrowser } })
    : null;

const CANDLES_TO_LOAD = 300; // as many as the script looks back over
const BOARD_STATES = ["untouched", "tapped"];

function table(name: string) {
  if (!db) throw new Error("Supabase is not set up");
  return db.from(name);
}

async function rows<T>(query: PromiseLike<{ data: unknown; error: { message: string } | null }>) {
  const { data, error } = await query;
  if (error) throw new Error("Supabase: " + error.message);
  return (data ?? []) as T[];
}

export function getMarkets() {
  return rows<Market>(table("markets").select("symbol, name, market_group, tradingview_symbol, unit, decimals, unit_size"));
}

export function getMarketStatus() {
  return rows<MarketStatus>(table("market_status").select("market, last_price, atr_1h, last_good_update, stale"));
}

/** Only what the board lists: active levels that are untouched or tapped. */
export function getLevels() {
  return rows<Level>(
    table("levels")
      .select(
        "market, timeframe, side, first_touch, last_touch, price, touches, touch_points, spread, tolerance, state, " +
          "score, score_touches, score_tightness, score_timeframe, score_rejection",
      )
      .eq("active", true)
      .in("state", BOARD_STATES)
      // Supabase returns 1,000 rows at most. Best first, so a cut could only drop the weakest.
      .order("score", { ascending: false }),
  );
}

/** The newest candles for one market and timeframe, oldest first. */
export async function getCandles(market: string, timeframe: Timeframe) {
  const newestFirst = await rows<Candle>(
    table("candles")
      .select("time, open, high, low, close")
      .eq("market", market)
      .eq("timeframe", timeframe)
      .order("time", { ascending: false })
      .limit(CANDLES_TO_LOAD),
  );
  return newestFirst.reverse();
}
