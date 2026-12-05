import type { IMarketDataProvider } from "@sage/provider-interface";
import { SymbolNotFoundError } from "@sage/provider-interface";
import type { Database } from "../db/client";
import { analystRatingsCache, newsCache } from "../db/schema";
import { PriceStore } from "../market-data/price-store";
import { BENCHMARKS } from "../services/valuation-series";
import { DEMO_HOLDINGS } from "./seed";

/** Where an asset page's ALL range starts (routes/asset.ts). */
const HISTORY_FROM = new Date("1970-01-01T00:00:00Z");

export interface RefreshDemoMarketDataDeps {
  db: Database;
  /** The real provider, unwrapped: what it returns is written straight to
   *  the store. */
  upstream: IMarketDataProvider;
  today?: Date;
  log?: (line: string) => void;
}

/**
 * Fetches everything the demo's pages show, once, for `sage demo reset`.
 *
 * A demo's API never calls a provider (demo/offline-provider.ts), so this is
 * the only time its prices move: every holding's daily history and latest
 * quote, and the benchmark series the Performance page compares against. It
 * writes straight to the price store rather than going through
 * `PersistedPriceProvider`, whose top-ups run behind the response and would
 * be cut off when the reset process exits.
 *
 * It also empties the news and analyst-ratings caches. The demo does not show
 * either (they are third-party content it may not republish), so nothing on
 * a demo box should be holding them.
 *
 * Best-effort per symbol: a failure is logged and the stored data stands, so
 * one bad night shows prices a day older, not an empty demo.
 */
export async function refreshDemoMarketData(deps: RefreshDemoMarketDataDeps): Promise<void> {
  const { db, upstream } = deps;
  const today = deps.today ?? new Date();
  const log = deps.log ?? (() => {});
  const store = new PriceStore(db);
  // Each listing's whole history, not just the demo book's: an asset page's
  // ALL range and its five-year yield band reach back further than the first
  // trade, and on a demo nothing else will ever fetch the difference. One
  // call per symbol either way.
  const from = HISTORY_FROM;
  const message = (err: unknown) => (err instanceof Error ? err.message : String(err));

  for (const h of DEMO_HOLDINGS) {
    try {
      const bars = await upstream.getHistoricalPrices(h.symbol, from, today);
      await store.writeBars(h.symbol, bars, new Date());
      await store.writeQuote(await upstream.getQuote(h.symbol), new Date());
    } catch (err) {
      log(`prices for ${h.symbol} failed: ${message(err)}`);
    }
  }

  // Each benchmark lists the same index under several providers' symbols;
  // the one this provider does not know is expected to be missing.
  for (const { symbols } of Object.values(BENCHMARKS)) {
    for (const symbol of symbols) {
      try {
        await store.writeBars(
          symbol,
          await upstream.getHistoricalPrices(symbol, from, today),
          new Date(),
        );
      } catch (err) {
        if (!(err instanceof SymbolNotFoundError)) {
          log(`benchmark ${symbol} failed: ${message(err)}`);
        }
      }
    }
  }

  await db.delete(newsCache);
  await db.delete(analystRatingsCache);
}
