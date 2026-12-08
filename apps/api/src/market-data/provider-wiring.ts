import type {
  IAnalystRatingsProvider,
  IMarketDataProvider,
  INewsProvider,
} from "@sage/provider-interface";
import { YahooFinanceProvider } from "@sage/provider-yahoo-finance";
import { EodhdProvider } from "@sage/provider-eodhd";
import { TwelveDataProvider } from "@sage/provider-twelvedata";
import type { Env } from "../env";
import { EnrichingProvider } from "./enriching-provider";
import { FallbackMarketDataProvider } from "./fallback-provider";
import { HealthTrackingProvider } from "./health-tracking-provider";
import { CustomIntelGuard } from "./custom-intel-guard";
import type { ProviderHealthRegistry } from "./provider-health";

/**
 * Which upstream providers this instance talks to, decided from `Env`.
 *
 * Lives outside `index.ts` so it can be tested: YAHOO_ENABLED=false promises
 * that Yahoo is never contacted, and the only way to hold that promise is to
 * check that no Yahoo client is ever constructed. Every Yahoo handle in the
 * API process is made through `makeYahoo`, so a test that counts its calls
 * covers all of them.
 */

type YahooClient = IMarketDataProvider & INewsProvider & IAnalystRatingsProvider;
export type MakeYahoo = () => YahooClient;

const defaultYahoo: MakeYahoo = () => new YahooFinanceProvider();

type ProviderEnv = Pick<
  Env,
  | "MARKET_DATA_PROVIDER"
  | "ENRICHMENT_PROVIDER"
  | "YAHOO_ENABLED"
  | "EODHD_API_TOKEN"
  | "TWELVEDATA_API_KEY"
  | "TWELVEDATA_CREDITS_PER_MINUTE"
  | "DEMO_MODE"
>;

/** The price chain: the configured provider, enriched and backed by Yahoo
 *  unless YAHOO_ENABLED=false. */
export function createMarketDataProvider(
  env: ProviderEnv,
  health: ProviderHealthRegistry,
  makeYahoo: MakeYahoo = defaultYahoo,
): IMarketDataProvider {
  // Every LEAF adapter is wrapped, never the composites: only here do we know
  // a provider's name, and only a leaf is a single upstream. The several Yahoo
  // instances all report to one "yahoo" entry.
  const yahoo = () => new HealthTrackingProvider("yahoo", makeYahoo(), health);
  let primary: IMarketDataProvider;
  switch (env.MARKET_DATA_PROVIDER) {
    case "yahoo":
      // parseEnv refuses this combination; checked again here because the
      // promise is "never", and a caller could build an Env by hand.
      if (!env.YAHOO_ENABLED) throw new Error("MARKET_DATA_PROVIDER=yahoo with Yahoo disabled");
      primary = yahoo();
      break;
    case "eodhd":
      primary = new HealthTrackingProvider(
        "eodhd",
        new EodhdProvider({ apiToken: env.EODHD_API_TOKEN! }),
        health,
      );
      break;
    case "twelvedata":
      primary = new HealthTrackingProvider(
        "twelvedata",
        new TwelveDataProvider({
          apiKey: env.TWELVEDATA_API_KEY!,
          creditsPerMinute: env.TWELVEDATA_CREDITS_PER_MINUTE,
        }),
        health,
      );
      break;
  }

  if (env.MARKET_DATA_PROVIDER === "yahoo") return primary;
  // Without Yahoo there is nothing to enrich from or fall back to: a symbol
  // the primary cannot serve stays unpriced, which the views already show as
  // a missing price, and profiles come from the primary alone.
  if (!env.YAHOO_ENABLED) return primary;

  if (env.ENRICHMENT_PROVIDER === "yahoo") {
    primary = new EnrichingProvider(primary, yahoo());
  }
  // Fallback chain: when the primary can't serve a symbol (missing from its
  // universe, or a free-tier quota ran out) fall back to Yahoo, which has broad
  // coverage and no key requirement.
  return new FallbackMarketDataProvider([primary, yahoo()]);
}

/** Dividend chain: primary, then EODHD (if a key is set), then Yahoo. */
export function createDividendProviders(
  env: ProviderEnv,
  provider: IMarketDataProvider,
  health: ProviderHealthRegistry,
  makeYahoo: MakeYahoo = defaultYahoo,
): IMarketDataProvider[] {
  const providers: IMarketDataProvider[] = [provider];
  if (env.DEMO_MODE) return providers;
  if (env.MARKET_DATA_PROVIDER !== "eodhd" && env.EODHD_API_TOKEN) {
    providers.push(
      new HealthTrackingProvider(
        "eodhd",
        new EodhdProvider({ apiToken: env.EODHD_API_TOKEN }),
        health,
      ),
    );
  }
  if (env.YAHOO_ENABLED && env.MARKET_DATA_PROVIDER !== "yahoo") {
    providers.push(new HealthTrackingProvider("yahoo", makeYahoo(), health));
  }
  return providers;
}

/**
 * News and analyst ratings: a direct Yahoo handle, bypassing the price chain
 * (which doesn't expose these capabilities). Only Yahoo supplies them, so
 * there is none when Yahoo is off, and none on a demo, where headlines and
 * ratings are third-party content it may not republish. `createApp` answers
 * those routes empty without one.
 *
 * The guard keeps custom holdings from ever being sent upstream.
 */
export function createIntelProvider(
  env: ProviderEnv,
  isCustom: (symbol: string) => Promise<boolean>,
  makeYahoo: MakeYahoo = defaultYahoo,
): (INewsProvider & IAnalystRatingsProvider) | undefined {
  if (env.DEMO_MODE || !env.YAHOO_ENABLED) return undefined;
  return new CustomIntelGuard(isCustom, makeYahoo());
}
