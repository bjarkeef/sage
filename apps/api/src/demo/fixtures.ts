import { Decimal, Money } from "@sage/core";
import type {
  AssetProfile,
  IHistoricalFxRateService,
  PriceBar,
  Quote,
  SearchResult,
} from "@sage/provider-interface";
import { FakeMarketDataProvider } from "@sage/provider-interface/testing";
import { DEMO_HOLDINGS } from "./seed";

/** Units of each currency per EUR: fixed, so a test can do the arithmetic. */
export const FIXED_RATES: Record<string, number> = { EUR: 1, USD: 1.1, CHF: 0.95 };

/** Every weekday from `from` to `to`, inclusive. */
function weekdays(from: string, to: string): Date[] {
  const out: Date[] = [];
  for (let d = new Date(`${from}T00:00:00Z`); d <= new Date(`${to}T00:00:00Z`);) {
    if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6) out.push(new Date(d));
    d = new Date(d.getTime() + 86_400_000);
  }
  return out;
}

/** A deterministic, gently rising price per symbol: 40 + 10·i at the start,
 *  up 0.02% a weekday. Shape is all a test needs; the numbers mean nothing. */
export function fakeBars(symbol: string, currency: string, from: string, to: string): PriceBar[] {
  const i = DEMO_HOLDINGS.findIndex((h) => h.symbol === symbol);
  const base = 40 + 10 * Math.max(i, 0);
  return weekdays(from, to).map((date, n) => {
    const close = Money.of((base * (1 + 0.0002 * n)).toFixed(2), currency);
    return { date, open: close, high: close, low: close, close, volume: new Decimal(1000) };
  });
}

/** A provider that knows every demo holding, with `fakeBars` history. */
export function demoFakeProvider(today: Date): FakeMarketDataProvider {
  const to = today.toISOString().slice(0, 10);
  const history: Record<string, PriceBar[]> = {};
  const quotes: Record<string, Quote> = {};
  const search: Record<string, SearchResult[]> = {};
  const profiles: Record<string, AssetProfile> = {};
  for (const h of DEMO_HOLDINGS) {
    history[h.symbol] = fakeBars(h.symbol, h.currency, "2021-12-01", to);
    const last = history[h.symbol]!.at(-1)!;
    quotes[h.symbol] = {
      symbol: h.symbol,
      price: last.close,
      asOf: last.date,
      previousClose: null,
    };
    search[h.symbol] = [
      {
        symbol: h.symbol,
        name: `${h.symbol} test listing`,
        exchange: "TEST",
        currency: h.currency,
        assetType: h.symbol.endsWith(".AS") ? "etf" : "stock",
      },
    ];
    profiles[h.symbol] = {
      ...search[h.symbol]![0]!,
      currency: h.currency,
      sector: "Test sector",
      industry: null,
      marketCap: null,
      peRatio: null,
      beta: null,
      fiftyTwoWeekHigh: null,
      fiftyTwoWeekLow: null,
      dividendYield: null,
      payoutRatio: null,
      trailingAnnualDividend: null,
      website: null,
      description: null,
      ceo: null,
      fullTimeEmployees: null,
      ipoDate: null,
      country: "United States",
      countryIso: "US",
      fund: null,
    };
  }
  return new FakeMarketDataProvider({ history, quotes, search, profiles });
}

/** Spot and historical rates that never move. */
export function fixedFx(): IHistoricalFxRateService {
  const per = (c: string) => new Decimal(FIXED_RATES[c] ?? 1);
  return {
    getRate: (from, to) => Promise.resolve(per(to).div(per(from))),
    getRates: (base, targets) =>
      Promise.resolve(new Map(targets.map((t) => [t, per(t).div(per(base))] as const))),
    getRateSeries: (base) =>
      Promise.resolve({
        rateOn: (_date: string, currency: string) => per(currency).div(per(base)),
        coversFrom: "1999-01-04",
      }),
  };
}
