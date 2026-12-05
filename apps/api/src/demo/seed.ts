import { eq, inArray } from "drizzle-orm";
import { makeSignature } from "better-auth/crypto";
import type {
  IHistoricalFxRateService,
  IMarketDataProvider,
  PriceBar,
  SearchResult,
} from "@sage/provider-interface";
import type { Auth } from "../auth";
import { getUserPortfolio } from "../auth";
import { createApp } from "../app";
import type { Database } from "../db/client";
import {
  analystRatingsCache,
  apiToken,
  assetProfile,
  customHolding,
  dividendHistory,
  importRow,
  instrument,
  newsCache,
  portfolio,
  transaction,
  user,
} from "../db/schema";
import { TOKEN_PREFIX, hashToken } from "../services/api-tokens";
import { ensureInstrument } from "../lib/ensure-instrument";
import { backfillProfiles } from "../market-data/asset-profile-cache";
import { syncDividends } from "../market-data/dividend-sync";
import { syncCustomIncome } from "../services/custom-income-sync";
import { reconcileDividends } from "../services/dividend-reconciliation";
import { DEMO_EMAIL, DEMO_NAME } from "./constants";

/**
 * The public demo's invented investor.
 *
 * Real, widely held securities, because live prices and real dividend
 * histories are what make a demo worth opening. The combination, the dates and
 * the amounts are invented: a European saver who started in January 2022 with
 * a lump sum, then put in a fixed amount every month, buying whichever holding
 * sat furthest under its target weight.
 *
 * The suffixed symbols are on the `ALLOWED` list in
 * tooling/eslint-config/rules/no-identifying-tickers.js for this file's sake.
 */
export interface DemoHolding {
  symbol: string;
  /** The listing currency the provider must report, checked before seeding:
   *  a wrong currency would make every converted figure in the demo wrong. */
  currency: string;
  /** Share of the portfolio the investor aims for, in percent. */
  targetPct: number;
  category: DemoCategory;
}

export type DemoCategory = "Core ETFs" | "Dividend growers" | "Income" | "Europe";

export const DEMO_HOLDINGS: readonly DemoHolding[] = [
  { symbol: "VWRL.AS", currency: "EUR", targetPct: 20, category: "Core ETFs" },
  { symbol: "VHYL.AS", currency: "EUR", targetPct: 10, category: "Core ETFs" },
  { symbol: "KO", currency: "USD", targetPct: 5, category: "Dividend growers" },
  { symbol: "PEP", currency: "USD", targetPct: 5, category: "Dividend growers" },
  { symbol: "JNJ", currency: "USD", targetPct: 5, category: "Dividend growers" },
  { symbol: "PG", currency: "USD", targetPct: 5, category: "Dividend growers" },
  { symbol: "MSFT", currency: "USD", targetPct: 7, category: "Dividend growers" },
  { symbol: "AAPL", currency: "USD", targetPct: 5, category: "Dividend growers" },
  { symbol: "TXN", currency: "USD", targetPct: 5, category: "Dividend growers" },
  { symbol: "MCD", currency: "USD", targetPct: 5, category: "Dividend growers" },
  { symbol: "O", currency: "USD", targetPct: 8, category: "Income" },
  { symbol: "ABBV", currency: "USD", targetPct: 5, category: "Income" },
  { symbol: "ALV.DE", currency: "EUR", targetPct: 8, category: "Europe" },
  { symbol: "NESN.SW", currency: "CHF", targetPct: 7, category: "Europe" },
];

export const DEMO_PLAN = {
  /** First trade month. Fixed, so the book always has the same long history. */
  start: "2022-01",
  /** The lump sum invested in the first month, in EUR. */
  lumpSumEur: 10_000,
  /** Put in every month after the first, in EUR. */
  monthlyEur: 750,
  /** Buys a month after the first: the holdings furthest under target. */
  buysPerMonth: 2,
  /** Trades fall on the first trading day on or after this day of the month. */
  tradeDay: 3,
  /** One trim, so realised gains have something to show. */
  trim: { symbol: "ABBV", month: "2024-06", fraction: 1 / 3 },
  savings: {
    symbol: "SAVINGS",
    name: "Savings account",
    balanceEur: 5_000,
    yearlyPct: "2.5",
    openedMonth: "2022-01",
  },
  goal: { incomeEur: 6_000, targetYear: 2040 },
} as const;

export interface PlannedTrade {
  symbol: string;
  type: "buy" | "sell";
  quantity: number;
  /** The bar's close, in the listing currency, as the provider gave it. */
  price: string;
  currency: string;
  tradeDate: string;
}

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Months from `start` (YYYY-MM) up to, not including, the month of `today`. */
export function tradeMonths(start: string, today: Date): string[] {
  const out: string[] = [];
  const [y0, m0] = start.split("-").map(Number) as [number, number];
  const end = today.getUTCFullYear() * 12 + today.getUTCMonth();
  for (let i = y0 * 12 + (m0 - 1); i < end; i++) {
    out.push(`${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`);
  }
  return out;
}

/** The first bar on or after `date`, from bars sorted by date. */
function barOnOrAfter(bars: readonly PriceBar[], date: string): PriceBar | undefined {
  return bars.find((b) => iso(b.date) >= date);
}

/**
 * Turns price history into the investor's trades. Pure: the same bars and
 * rates give the same book, so a nightly reset reproduces yesterday's demo
 * plus whatever month has since closed.
 *
 * Prices are each bar's close. Yahoo's close is split-adjusted, so share
 * counts come out in today's units and agree with today's quotes and the
 * provider's (equally adjusted) dividends even across a split.
 *
 * @param rateOn units of `currency` per EUR on `date`; EUR itself is 1.
 */
export function planTrades(
  holdings: readonly DemoHolding[],
  bars: ReadonlyMap<string, readonly PriceBar[]>,
  rateOn: (date: string, currency: string) => number | null,
  today: Date,
  plan = DEMO_PLAN,
): PlannedTrade[] {
  const trades: PlannedTrade[] = [];
  const shares = new Map<string, number>(holdings.map((h) => [h.symbol, 0]));
  let cashEur = 0;

  const months = tradeMonths(plan.start, today);
  months.forEach((month, index) => {
    const day = `${month}-${String(plan.tradeDay).padStart(2, "0")}`;
    // Each holding's price this month, in its own currency and in EUR.
    const quotes = new Map<string, { bar: PriceBar; eur: number; rate: number }>();
    for (const h of holdings) {
      const bar = barOnOrAfter(bars.get(h.symbol) ?? [], day);
      if (!bar || iso(bar.date) >= iso(today) || !bar.date.toISOString().startsWith(month)) {
        continue;
      }
      const rate = h.currency === "EUR" ? 1 : rateOn(iso(bar.date), h.currency);
      if (!rate) continue;
      quotes.set(h.symbol, { bar, eur: Number(bar.close.amount.toString()) / rate, rate });
    }

    cashEur += index === 0 ? plan.lumpSumEur : plan.monthlyEur;

    if (month === plan.trim.month) {
      const q = quotes.get(plan.trim.symbol);
      const held = shares.get(plan.trim.symbol) ?? 0;
      const qty = Math.floor(held * plan.trim.fraction);
      if (q && qty > 0) {
        trades.push(trade(plan.trim.symbol, "sell", qty, q.bar, holdings));
        shares.set(plan.trim.symbol, held - qty);
        cashEur += qty * q.eur;
      }
    }

    const valueEur = (s: string) => (shares.get(s) ?? 0) * (quotes.get(s)?.eur ?? 0);
    const totalEur = holdings.reduce((sum, h) => sum + valueEur(h.symbol), 0) + cashEur;
    // Furthest under target first; ties keep list order, so it is stable.
    const byShortfall = holdings
      .filter((h) => quotes.has(h.symbol))
      .map((h) => ({ h, short: (totalEur * h.targetPct) / 100 - valueEur(h.symbol) }))
      .sort((a, b) => b.short - a.short);

    // The first month spreads the lump sum across every holding; later months
    // top up the few furthest behind, which is how people rebalance with new
    // money rather than by selling.
    const maxBuys = index === 0 ? holdings.length : plan.buysPerMonth;
    let buys = 0;
    for (const { h, short } of byShortfall) {
      if (buys >= maxBuys) break;
      const q = quotes.get(h.symbol)!;
      const want = index === 0 ? short : Math.max(short, cashEur / (maxBuys - buys));
      const qty = Math.floor(Math.min(cashEur, want) / q.eur);
      if (qty < 1) continue;
      trades.push(trade(h.symbol, "buy", qty, q.bar, holdings));
      shares.set(h.symbol, (shares.get(h.symbol) ?? 0) + qty);
      cashEur -= qty * q.eur;
      buys += 1;
    }
  });

  return trades;
}

function trade(
  symbol: string,
  type: "buy" | "sell",
  quantity: number,
  bar: PriceBar,
  holdings: readonly DemoHolding[],
): PlannedTrade {
  return {
    symbol,
    type,
    quantity,
    price: bar.close.amount.toDecimalPlaces(4).toString(),
    currency: holdings.find((h) => h.symbol === symbol)!.currency,
    tradeDate: iso(bar.date),
  };
}

/**
 * Removes the demo account and everything it owns. Most of it cascades from
 * the user row; trades, import rows and the custom holding's catalogue entry
 * do not, so they go first. The shared price, FX and instrument caches stay:
 * they are what makes the first page after a reset fast.
 */
export async function deleteDemoAccount(db: Database): Promise<boolean> {
  const [found] = await db.select({ id: user.id }).from(user).where(eq(user.email, DEMO_EMAIL));
  if (!found) return false;
  await db.transaction(async (tx) => {
    const portfolios = await tx
      .select({ id: portfolio.id })
      .from(portfolio)
      .where(eq(portfolio.userId, found.id));
    const ids = portfolios.map((p) => p.id);
    if (ids.length > 0) {
      const custom = await tx
        .select({ symbol: customHolding.symbol })
        .from(customHolding)
        .where(inArray(customHolding.portfolioId, ids));
      const symbols = custom.map((c) => c.symbol);
      await tx.delete(importRow).where(inArray(importRow.portfolioId, ids));
      await tx.delete(transaction).where(inArray(transaction.portfolioId, ids));
      if (symbols.length > 0) {
        for (const table of [assetProfile, newsCache, analystRatingsCache, dividendHistory]) {
          await tx.delete(table).where(inArray(table.symbol, symbols));
        }
        await tx.delete(instrument).where(inArray(instrument.symbol, symbols));
      }
    }
    await tx.delete(user).where(eq(user.id, found.id));
  });
  return true;
}

export interface ResetDemoDeps {
  db: Database;
  auth: Auth;
  /** Used for every route the seed calls, and for the price history. */
  provider: IMarketDataProvider;
  fx: IHistoricalFxRateService;
  /** DEMO_MCP_TOKEN, when the demo publishes one. */
  mcpToken?: string;
  today?: Date;
  log?: (line: string) => void;
}

export interface ResetDemoResult {
  trades: number;
  firstTrade: string;
  lastTrade: string;
}

/**
 * Deletes the demo account and builds it again.
 *
 * Settings, the savings account, the goal and the categories go through the
 * app's own routes, signed in as the demo user, so they carry every
 * validation and side effect a person entering them would get. The trades are
 * inserted directly (see below for why). The app used here is a normal one,
 * not a demo one: the demo's guard would rightly refuse these writes.
 *
 * Every provider call happens before anything is deleted, so an outage at
 * reset time leaves the previous demo standing.
 */
export async function resetDemo(deps: ResetDemoDeps): Promise<ResetDemoResult> {
  const { db, auth, provider, fx } = deps;
  const today = deps.today ?? new Date();
  const log = deps.log ?? (() => {});

  // Check everything that can fail on the network BEFORE deleting anything,
  // so a provider outage at 03:30 leaves yesterday's demo standing.
  const from = new Date(`${DEMO_PLAN.start}-01T00:00:00Z`);
  const bars = new Map<string, PriceBar[]>();
  const listings = new Map<
    string,
    Pick<SearchResult, "symbol" | "name" | "exchange" | "currency" | "assetType">
  >();
  for (const h of DEMO_HOLDINGS) {
    // Search is what the app's own instrument picker uses, so prefer its
    // listing. A one-letter ticker like O may not come back as an exact match
    // from a text search, and the profile carries the same fields.
    const found =
      (await provider.searchSymbol(h.symbol)).find((r) => r.symbol === h.symbol) ??
      (await provider.getAssetProfile(h.symbol).catch(() => null));
    if (!found) throw new Error(`${h.symbol}: the market-data provider does not list it`);
    if (found.currency !== h.currency) {
      throw new Error(`${h.symbol}: listed in ${found.currency}, the demo expects ${h.currency}`);
    }
    listings.set(h.symbol, found);
    const history = await provider.getHistoricalPrices(h.symbol, from, today, {
      requireFrom: from,
    });
    if (history.length === 0) throw new Error(`${h.symbol}: no price history`);
    bars.set(
      h.symbol,
      [...history].sort((a, b) => a.date.getTime() - b.date.getTime()),
    );
  }
  const currencies = [...new Set(DEMO_HOLDINGS.map((h) => h.currency))];
  const series = await fx.getRateSeries("EUR", currencies, iso(from), iso(today));
  if (series.coversFrom === null || series.coversFrom > iso(from)) {
    throw new Error(
      `FX rates for ${currencies.join(", ")} start ${series.coversFrom ?? "nowhere"}; ` +
        `the demo needs them from ${iso(from)}`,
    );
  }
  const trades = planTrades(
    DEMO_HOLDINGS,
    bars,
    (date, ccy) => {
      const r = series.rateOn(date, ccy);
      return r ? Number(r.toString()) : null;
    },
    today,
  );
  if (trades.length === 0) throw new Error("the plan produced no trades; check the price history");
  log(`planned ${trades.length} trades from ${trades[0]!.tradeDate}`);

  await deleteDemoAccount(db);

  const ctx = await auth.$context;
  const created = await ctx.internalAdapter.createUser(
    {
      email: DEMO_EMAIL,
      name: DEMO_NAME,
      emailVerified: true,
    },
    { method: "admin" },
  );
  if (!created) throw new Error("could not create the demo user");
  // The portfolio comes from the user-create hook in auth.ts; getUserPortfolio
  // below fails loudly if that ever stops being true.

  const session = await ctx.internalAdapter.createSession(created.id, true, {
    ipAddress: "",
    userAgent: "",
  });
  const cookie = `${ctx.authCookies.sessionToken.name}=${session.token}.${await makeSignature(
    session.token,
    ctx.secret,
  )}`;
  const app = createApp(db, provider, auth, undefined, fx, [provider], { allowSignup: false });
  const call = async (method: string, path: string, body?: unknown) => {
    const res = await app.request(path, {
      method,
      headers: { cookie, "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${await res.text()}`);
    return res;
  };

  const { id: portfolioId } = await getUserPortfolio(db, created.id);
  const s = DEMO_PLAN.savings;
  const opened = `${s.openedMonth}-01`;

  try {
    await call("PATCH", "/user/settings", { displayCurrency: "EUR" });

    // Trades go straight into the ledger rather than through POST
    // /transactions: that route starts a background dividend fetch per buy,
    // which is right for a person adding one trade and wrong for a script
    // adding a hundred — a burst at the provider, and work still running after
    // the reset says it is done. The route's other checks are a currency
    // agreement and an oversell guard; the plan uses one currency per holding
    // and its tests prove it never sells more than it holds.
    for (const h of DEMO_HOLDINGS) {
      const listing = listings.get(h.symbol)!;
      await ensureInstrument(db, {
        symbol: listing.symbol,
        name: listing.name,
        exchange: listing.exchange,
        currency: listing.currency,
        assetType: listing.assetType,
      });
    }
    await db.insert(transaction).values(
      trades.map((t) => ({
        portfolioId,
        instrumentSymbol: t.symbol,
        type: t.type,
        quantity: String(t.quantity),
        price: t.price,
        currency: t.currency,
        tradeDate: t.tradeDate,
      })),
    );

    await call("POST", "/custom-holdings", {
      symbol: s.symbol,
      name: s.name,
      currency: "EUR",
      holdingType: "savings",
      country: null,
      sector: null,
      note: "An invented account for the demo.",
      initialPrice: { date: opened, price: "1" },
      income: {
        yearlyPct: s.yearlyPct,
        frequencyUnit: "month",
        frequencyInterval: 1,
        firstPaymentDate: `${s.openedMonth}-28`,
        reinvest: true,
        autoAdd: true,
      },
    });
    await db.insert(transaction).values({
      portfolioId,
      instrumentSymbol: s.symbol,
      type: "buy",
      quantity: String(s.balanceEur),
      price: "1",
      currency: "EUR",
      tradeDate: opened,
    });

    await call("PUT", "/goal", {
      type: "passive_income",
      amount: DEMO_PLAN.goal.incomeEur,
      targetYear: DEMO_PLAN.goal.targetYear,
      monthlyContribution: DEMO_PLAN.monthlyEur,
      contributionIncrease: "inflation",
      contributionIncreasePct: null,
      divYieldPct: null,
      divGrowthPct: null,
      annualReturnPct: null,
      adjustGoalForInflation: true,
      inflationPct: 2.5,
      reinvestDividends: true,
      suggestAlternative: true,
    });

    const categories = (["Core ETFs", "Dividend growers", "Income", "Europe"] as const).map(
      (name) => {
        const members = DEMO_HOLDINGS.filter((h) => h.category === name);
        return {
          name,
          targetPct: members.reduce((sum, h) => sum + h.targetPct, 0),
          holdings: members.map((h) => ({ symbol: h.symbol })),
        };
      },
    );
    await call("PUT", "/categories", { categories, rootHoldings: [] });
  } finally {
    await ctx.internalAdapter.deleteSession(session.token);
  }

  // The work a visitor's first page would otherwise trigger, awaited here so
  // the reset finishes with nothing left running: each holding's profile
  // (without it Diversification reads "Unknown" until someone has opened it
  // once), its real payment history, the savings account's interest, and the
  // dividends received. Profiles are fetched again even when stored ones are
  // fresh: a demo's API never fetches one itself (demo/offline-provider.ts),
  // so this is the only refresh they get.
  const profiles = await backfillProfiles(
    db,
    provider,
    DEMO_HOLDINGS.map((h) => h.symbol),
    { refresh: true },
  );
  if (profiles.failed > 0) log(`profiles: ${profiles.failed} of ${DEMO_HOLDINGS.length} failed`);
  for (const h of DEMO_HOLDINGS) {
    await syncDividends(db, [provider], h.symbol).catch((err: unknown) => {
      log(
        `dividend history for ${h.symbol} failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    });
  }
  await syncCustomIncome(db, created.id, today);
  await reconcileDividends(db, created.id);

  if (deps.mcpToken) {
    await db.insert(apiToken).values({
      userId: created.id,
      name: "Public demo token",
      prefix: deps.mcpToken.slice(0, TOKEN_PREFIX.length + 4),
      tokenHash: hashToken(deps.mcpToken),
    });
  }

  return {
    trades: trades.length,
    firstTrade: trades[0]!.tradeDate,
    lastTrade: trades.at(-1)!.tradeDate,
  };
}
