import { describe, it, expect } from "vitest";
import { SymbolNotFoundError, type IMarketDataProvider } from "@sage/provider-interface";
import type { Database } from "../db/client";
import { OfflineDemoProvider } from "./offline-provider";

// Only getAssetProfile touches the database; it is covered by
// offline.integration.test.ts.
const provider: IMarketDataProvider = new OfflineDemoProvider({} as Database);

describe("OfflineDemoProvider", () => {
  it("has no quote or history for any symbol", async () => {
    await expect(provider.getQuote("KO")).rejects.toBeInstanceOf(SymbolNotFoundError);
    await expect(
      provider.getHistoricalPrices("KO", new Date("2025-01-01"), new Date("2025-02-01")),
    ).rejects.toBeInstanceOf(SymbolNotFoundError);
  });

  it("finds nothing and reports no new dividends", async () => {
    expect(await provider.searchSymbol("KO")).toEqual([]);
    expect(await provider.getDividendHistory("KO")).toEqual([]);
  });
});
