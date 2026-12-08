import { describe, expect, it, vi } from "vitest";
import type { IMarketDataProvider } from "@sage/provider-interface";
import { parseEnv } from "../env";
import { ProviderHealthRegistry } from "./provider-health";
import {
  createDividendProviders,
  createIntelProvider,
  createMarketDataProvider,
  type MakeYahoo,
} from "./provider-wiring";

const base = {
  DATABASE_URL: "postgres://x",
  BETTER_AUTH_SECRET: "test-secret-at-least-32-characters-long",
};
const licensed = { ...base, MARKET_DATA_PROVIDER: "twelvedata", TWELVEDATA_API_KEY: "k" };

/** A stand-in Yahoo client that is never called: these tests only count how
 *  many were built. */
function yahooSpy() {
  return vi.fn<MakeYahoo>(() => ({}) as ReturnType<MakeYahoo>);
}

/** Every Yahoo handle the API process would make, for one environment. */
function wireAll(source: Record<string, string>, makeYahoo: MakeYahoo) {
  const env = parseEnv(source);
  const health = new ProviderHealthRegistry();
  const provider = createMarketDataProvider(env, health, makeYahoo);
  const dividends = createDividendProviders(env, provider, health, makeYahoo);
  const intel = createIntelProvider(env, () => Promise.resolve(false), makeYahoo);
  return { provider, dividends, intel };
}

describe("provider wiring with YAHOO_ENABLED=false", () => {
  // The promise is "never contacts Yahoo", which also means never letting
  // yahoo-finance2 submit Yahoo's consent form. Holding it means never
  // building a client, so that is what is counted.
  it("builds no Yahoo client at all", () => {
    const makeYahoo = yahooSpy();
    const { intel, dividends } = wireAll({ ...licensed, YAHOO_ENABLED: "false" }, makeYahoo);
    expect(makeYahoo).not.toHaveBeenCalled();
    expect(intel).toBeUndefined();
    expect(dividends).toHaveLength(1);
  });

  it("still uses an EODHD key for dividends", () => {
    const makeYahoo = yahooSpy();
    const { dividends } = wireAll(
      { ...licensed, YAHOO_ENABLED: "false", EODHD_API_TOKEN: "e" },
      makeYahoo,
    );
    expect(makeYahoo).not.toHaveBeenCalled();
    expect(dividends).toHaveLength(2);
  });

  it("refuses an Env that names Yahoo as the price provider anyway", () => {
    const env = {
      ...parseEnv(licensed),
      MARKET_DATA_PROVIDER: "yahoo" as const,
      YAHOO_ENABLED: false,
    };
    const makeYahoo = yahooSpy();
    expect(() => createMarketDataProvider(env, new ProviderHealthRegistry(), makeYahoo)).toThrow();
    expect(makeYahoo).not.toHaveBeenCalled();
  });
});

describe("provider wiring by default", () => {
  // The contrast that makes the test above mean something: the same wiring
  // does reach Yahoo when it is allowed to.
  it("falls back to, enriches from, and takes news from Yahoo with a licensed key", () => {
    const makeYahoo = yahooSpy();
    const { intel, dividends } = wireAll(licensed, makeYahoo);
    // enrichment + price fallback + dividend fallback + news/ratings
    expect(makeYahoo).toHaveBeenCalledTimes(4);
    expect(intel).toBeDefined();
    expect(dividends).toHaveLength(2);
  });

  it("uses one Yahoo client for prices and one for news on a stock install", () => {
    const makeYahoo = yahooSpy();
    const { provider, intel } = wireAll(base, makeYahoo);
    expect(makeYahoo).toHaveBeenCalledTimes(2);
    expect(intel).toBeDefined();
    expect(provider satisfies IMarketDataProvider).toBeDefined();
  });

  it("has no news on a demo", () => {
    const makeYahoo = yahooSpy();
    const { intel } = wireAll({ ...base, DEMO_MODE: "true", ALLOW_SIGNUP: "false" }, makeYahoo);
    expect(intel).toBeUndefined();
  });
});
