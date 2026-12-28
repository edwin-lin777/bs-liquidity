import { getCandles, getLevels, getMarkets, getMarketStatus } from "@/lib/data";
import Board from "./Board";
import { rankLevels } from "./helpers";
import "./board.css";

export default async function BoardPage() {
  const [markets, status, levels] = await Promise.all([getMarkets(), getMarketStatus(), getLevels()]);
  const ranked = rankLevels(levels, status);
  const top = ranked[0];
  const candles = top ? await getCandles(top.market, top.timeframe) : [];
  return <Board markets={markets} status={status} levels={ranked} candles={candles} />;
}
