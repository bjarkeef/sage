import { it, expect, beforeAll, afterAll } from "vitest";
import { count, eq } from "drizzle-orm";
import { SymbolNotFoundError } from "@sage/provider-interface";
import { describeDb, withTestDb, type TestDb } from "../testing";
import { assetProfile, instrument, newsCache } from "../db/schema";
import { PriceStore } from "../market-data/price-store";
import { PersistedPriceProvider } from "../market-data/persisted-price-provider";
import { backfillProfiles, getCachedOrFetchProfile } from "../market-data/asset-profile-cache";
import { refreshDemoMarketData } from "./market-data";
import { OfflineDemoProvider } from "./offline-provider";
import { DEMO_HOLDINGS } from "./seed";
import { demoFakeProvider } from "./fixtures";

const today = new Date("2026-12-02T10:00:00Z");

describeDb("a demo serves only what its reset stored", () => {
  let tdb: TestDb;
  let served: PersistedPriceProvider;

  beforeAll(async () => {
    tdb = await withTestDb();
    // A headline cached before the demo stopped showing them.
    await tdb.db
      .insert(instrument)
      .values({ symbol: "KO", name: "KO", exchange: "TEST", currency: "USD", assetType: "stock" });
    await tdb.db.insert(newsCache).values({ symbol: "KO", articles: [] });

    const upstream = demoFakeProvider(today);
    await refreshDemoMarketData({ db: tdb.db, upstream, today });
    await backfillProfiles(tdb.db, upstream, ["KO"], { refresh: true });
    // The chain index.ts builds on a demo, minus the caching layer.
    served = new PersistedPriceProvider(new PriceStore(tdb.db), new OfflineDemoProvider(tdb.db));
  }, 60_000);
  afterAll(async () => {
    await tdb.stop();
  });

  it("stores every holding's quote and whole history at reset", async () => {
    const store = new PriceStore(tdb.db);
    for (const h of DEMO_HOLDINGS) {
      expect(await store.readQuote(h.symbol), h.symbol).not.toBeNull();
      // Before the demo's first trade (2022-01): an asset page's ALL range
      // and five-year yield band need more than the book does.
      expect((await store.coverage(h.symbol))?.earliest, h.symbol).toBe("2021-12-01");
    }
  });

  it("empties the news cache at reset", async () => {
    const [row] = await tdb.db.select({ n: count() }).from(newsCache);
    expect(row?.n).toBe(0);
  });

  it("serves a held symbol's stored quote", async () => {
    const quote = await served.getQuote("KO");
    expect(quote.symbol).toBe("KO");
  });

  it("never looks up a symbol the demo does not hold", async () => {
    await expect(served.getQuote("NOTHELD")).rejects.toBeInstanceOf(SymbolNotFoundError);
    await expect(
      served.getHistoricalPrices("NOTHELD", new Date("2025-01-01"), today),
    ).rejects.toBeInstanceOf(SymbolNotFoundError);
    expect(await served.searchSymbol("KO")).toEqual([]);
  });

  it("serves a stored profile however old it is", async () => {
    await tdb.db
      .update(assetProfile)
      .set({ fetchedAt: new Date("2020-01-01T00:00:00Z") })
      .where(eq(assetProfile.symbol, "KO"));
    const profile = await getCachedOrFetchProfile(tdb.db, served, "KO");
    expect(profile.sector).toBe("Test sector");
  });
});
