import type {
  AssetProfile,
  Dividend,
  IMarketDataProvider,
  PriceBar,
  Quote,
  SearchResult,
} from "@sage/provider-interface";
import { SymbolNotFoundError } from "@sage/provider-interface";
import type { Database } from "../db/client";
import { readStoredProfile } from "../market-data/asset-profile-cache";

/**
 * The public demo's market-data leaf: it never calls a provider.
 *
 * A demo shows its data to anyone who visits, and the free sources Sage uses
 * (Yahoo's above all) allow personal use, not redistribution. So the demo's
 * API process reads only what `sage demo reset` stored overnight, and the
 * reset is the one thing on a demo box that reaches a provider. A visitor can
 * neither trigger a fetch nor look up a symbol the demo does not hold.
 *
 * It sits where the real provider would, under `PersistedPriceProvider`, so
 * stored quotes and bars are served exactly as on any instance; this only
 * answers the misses:
 *
 * - quotes and history: `SymbolNotFoundError`, which every caller already
 *   treats as "no data for this symbol" without marking a provider unhealthy;
 * - dividends: none, which `syncDividends` reads as "nothing new" and leaves
 *   the stored history alone;
 * - search: no results;
 * - profiles: the stored row whatever its age, so the 24-hour profile cache
 *   expiring between two resets does not blank the asset pages.
 */
export class OfflineDemoProvider implements IMarketDataProvider {
  constructor(private readonly db: Database) {}

  getQuote(symbol: string): Promise<Quote> {
    return Promise.reject(new SymbolNotFoundError(symbol));
  }

  getHistoricalPrices(symbol: string): Promise<PriceBar[]> {
    return Promise.reject(new SymbolNotFoundError(symbol));
  }

  getDividendHistory(): Promise<Dividend[]> {
    return Promise.resolve([]);
  }

  searchSymbol(): Promise<SearchResult[]> {
    return Promise.resolve([]);
  }

  async getAssetProfile(symbol: string): Promise<AssetProfile> {
    const stored = await readStoredProfile(this.db, symbol);
    if (!stored) throw new SymbolNotFoundError(symbol);
    return stored;
  }
}
