import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import type { IMarketDataProvider, IFxRateService } from "@sage/provider-interface";
import type { Database } from "../db/client";
import { buildPortfolioView } from "../services/portfolio-view";
import { buildDividendIncomeView } from "../services/dividend-income-view";
import { buildPerformanceView } from "../services/performance-view";
import { buildDiversificationView } from "../services/diversification-view";
import { buildGoalView } from "../services/goal-view";
import { buildTransactionRows } from "../services/export-view";
import { BENCHMARKS } from "../services/valuation-series";
import { reconcileDividends } from "../services/dividend-reconciliation";
import { syncCustomIncome } from "../services/custom-income-sync";
import { withWeights } from "./weights";

export interface McpDeps {
  db: Database;
  provider: IMarketDataProvider;
  fxRateService?: IFxRateService;
  dividendProviders?: IMarketDataProvider[];
}

export const MCP_SERVER_NAME = "sage";

const INSTRUCTIONS = `Sage is a self-hosted dividend and investment portfolio tracker. These tools read one person's own book from their own Sage server. They are read-only: nothing here can buy, sell, import or edit anything.

Conventions:
- Money is { amount, currency } with amount as a decimal string. Do not round it before doing arithmetic.
- "currency" arguments are ISO 4217 codes (EUR, USD, DKK...). Omit to use the owner's display currency. When a total would span currencies Sage has no rate for, it is withheld or flagged (fxIncomplete) rather than guessed.
- Dividend payments carry a certainty: paid (cash landed), confirmed (ex-date passed, payment pending), declared (announced by the issuer) or estimated (Sage's forecast from past payments, growth capped at 10% a year).
- Returns are fractions (0.05 = 5%). Performance is time-weighted, so deposits do not count as gains.

This is the owner's real financial data. Describe it; do not give personalised investment advice as if it were certain.`;

const currencyArg = z
  .string()
  .regex(/^[A-Za-z]{3}$/, "A three-letter currency code, such as EUR")
  .transform((v) => v.toUpperCase())
  .optional()
  .describe("ISO 4217 display currency, e.g. EUR. Omit to use the owner's setting.");

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "A date as YYYY-MM-DD");

const READ_ONLY = { readOnlyHint: true, openWorldHint: false } as const;

function json(value: unknown): CallToolResult {
  return { content: [{ type: "text", text: JSON.stringify(value) }] };
}

function failure(err: unknown): CallToolResult {
  const message = err instanceof Error ? err.message : String(err);
  return { isError: true, content: [{ type: "text", text: `Sage could not answer: ${message}` }] };
}

/** The same lazy housekeeping every web read runs first (each is throttled
 *  internally), so an owner who only ever asks through an agent still gets
 *  reconciled dividends. Neither may fail a read. */
async function prepareReads(db: Database, userId: string): Promise<void> {
  try {
    await syncCustomIncome(db, userId);
  } catch (err) {
    console.warn("custom income sync failed:", err instanceof Error ? err.message : err);
  }
  try {
    await reconcileDividends(db, userId);
  } catch (err) {
    console.warn("dividend reconciliation failed", err);
  }
}

export type PaymentCertainty = "paid" | "confirmed" | "declared" | "estimated";

export interface PaymentRow {
  date: string;
  symbol: string;
  name: string;
  certainty: PaymentCertainty;
  income: string;
  currency: string;
  amountPerShare: string | null;
  exDate: string | null;
}

/** Flattens the income view's four row families into one dated list. */
export function paymentRows(
  view: Awaited<ReturnType<typeof buildDividendIncomeView>>,
  todayIso: string,
): PaymentRow[] {
  const rows: PaymentRow[] = [];
  for (const r of view.retroactive) {
    const date = r.paymentDate ?? r.exDate;
    rows.push({
      date,
      symbol: r.symbol,
      name: r.name,
      certainty: date > todayIso ? "confirmed" : "paid",
      income: r.income,
      currency: r.currency,
      amountPerShare: r.amountPerShare ?? null,
      exDate: r.exDate,
    });
  }
  for (const r of view.announced) {
    rows.push({
      date: r.paymentDate ?? r.exDate,
      symbol: r.symbol,
      name: r.name,
      certainty: "declared",
      income: r.income,
      currency: r.currency,
      amountPerShare: r.amountPerShare,
      exDate: r.exDate,
    });
  }
  for (const r of [...view.projected, ...view.longRange]) {
    rows.push({
      date: r.paymentDate ?? r.projectedExDate,
      symbol: r.symbol,
      name: r.name,
      certainty: "estimated",
      income: r.income,
      currency: r.currency,
      amountPerShare: r.amountPerShare,
      exDate: r.projectedExDate,
    });
  }
  return rows.sort((a, b) => a.date.localeCompare(b.date) || a.symbol.localeCompare(b.symbol));
}

function shiftYears(iso: string, years: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCFullYear(d.getUTCFullYear() + years);
  return d.toISOString().slice(0, 10);
}

/** One MCP server per request, bound to the token's owner. The endpoint is
 *  stateless, so there is no session to leak between owners. */
export function createSageMcpServer(
  deps: McpDeps,
  userId: string,
  opts: { version: string; now?: () => Date },
): McpServer {
  const { db } = deps;
  const now = opts.now ?? (() => new Date());
  const server = new McpServer(
    { name: MCP_SERVER_NAME, title: "Sage", version: opts.version },
    { instructions: INSTRUCTIONS },
  );

  server.registerTool(
    "get_holdings",
    {
      title: "Holdings",
      description:
        "Every open position with quantity, average cost, current price, market value, gain/loss, daily change, dividends received and weight (its fraction of the book's market value; null when unpriced or when values span currencies Sage has no rate for), plus totals per currency and today's change.",
      inputSchema: { currency: currencyArg },
      annotations: READ_ONLY,
    },
    async ({ currency }) => {
      try {
        await prepareReads(db, userId);
        const view = await buildPortfolioView(deps, userId, { currency: currency ?? null });
        return json({
          currency: view.targetCurrency,
          todayChange: view.todayChange,
          totalReturn: view.totalReturn,
          ...view.body,
          positions: withWeights(view.body.positions),
        });
      } catch (err) {
        return failure(err);
      }
    },
  );

  server.registerTool(
    "get_dividend_income",
    {
      title: "Dividend income summary",
      description:
        "Trailing and forward twelve-month dividend income, income by month and by year received, forward income per holding with its 5-year dividend growth rate, and income grouped by sector/category. Use list_dividend_payments for individual payments.",
      inputSchema: { currency: currencyArg },
      annotations: READ_ONLY,
    },
    async ({ currency }) => {
      try {
        await prepareReads(db, userId);
        const view = await buildDividendIncomeView(deps, userId, { currency: currency ?? null });
        return json({
          summary: view.summary,
          perHolding: view.perHolding,
          incomeByGroup: view.incomeByGroup,
          dividendTaxRate: view.dividendTaxRate,
          projectedThrough: view.projectedThrough,
          fxIncomplete: view.fxIncomplete,
          fxStale: view.fxStale,
          fxRatesAsOf: view.fxRatesAsOf,
        });
      } catch (err) {
        return failure(err);
      }
    },
  );

  server.registerTool(
    "list_dividend_payments",
    {
      title: "Dividend payments",
      description:
        "Individual dividend payments, received and expected, by payment date. Each row has a certainty: paid, confirmed, declared or estimated. Defaults to the last twelve months and the next twelve. The forecast reaches three years ahead at most.",
      inputSchema: {
        from: isoDate.optional().describe("First payment date, inclusive. Default: a year ago."),
        to: isoDate.optional().describe("Last payment date, inclusive. Default: a year from now."),
        symbol: z.string().min(1).max(40).optional().describe("Only this ticker."),
        certainty: z
          .array(z.enum(["paid", "confirmed", "declared", "estimated"]))
          .optional()
          .describe("Only these certainties. Default: all."),
        currency: currencyArg,
      },
      annotations: READ_ONLY,
    },
    async ({ from, to, symbol, certainty, currency }) => {
      try {
        await prepareReads(db, userId);
        const today = now().toISOString().slice(0, 10);
        const start = from ?? shiftYears(today, -1);
        const end = to ?? shiftYears(today, 1);
        const view = await buildDividendIncomeView(deps, userId, { currency: currency ?? null });
        const wanted = symbol?.toUpperCase();
        const payments = paymentRows(view, today).filter(
          (r) =>
            r.date >= start &&
            r.date <= end &&
            (!wanted || r.symbol.toUpperCase() === wanted) &&
            (!certainty || certainty.includes(r.certainty)),
        );
        return json({ from: start, to: end, count: payments.length, payments });
      } catch (err) {
        return failure(err);
      }
    },
  );

  const benchmarkIds = Object.keys(BENCHMARKS) as [string, ...string[]];
  server.registerTool(
    "get_performance",
    {
      title: "Performance",
      description: `Time-weighted return over a range (annualised past one year), money gain, volatility, maximum drawdown, best and worst day, and comparison against total-return benchmarks (${Object.entries(
        BENCHMARKS,
      )
        .map(([id, b]) => `${id} = ${b.name}`)
        .join(", ")}). Daily series are left out.`,
      inputSchema: {
        range: z.enum(["1W", "1M", "3M", "YTD", "1Y", "ALL"]).optional().describe("Default 1Y."),
        benchmarks: z.array(z.enum(benchmarkIds)).max(benchmarkIds.length).optional(),
        currency: currencyArg,
      },
      annotations: READ_ONLY,
    },
    async ({ range, benchmarks, currency }) => {
      try {
        await prepareReads(db, userId);
        const view = await buildPerformanceView(deps, userId, {
          range,
          currency: currency ?? null,
          benchmarks,
          repairHistory: true,
        });
        // Daily points are for drawing; an agent asked for the figures.
        return json({
          ...view,
          indexSeries: undefined,
          benchmarks: view.benchmarks.map((b) => ({ id: b.id, name: b.name, twr: b.twr })),
        });
      } catch (err) {
        return failure(err);
      }
    },
  );

  server.registerTool(
    "get_diversification",
    {
      title: "Diversification",
      description:
        "Portfolio weights by sector (plain and X-Ray, which looks through funds to their holdings), country, region, asset class and currency, plus the largest look-through holdings. Anything Sage cannot classify is reported as Unknown.",
      inputSchema: {
        currency: currencyArg,
        xrayHoldingsLimit: z
          .number()
          .int()
          .min(0)
          .max(500)
          .optional()
          .describe("How many look-through holdings to return, largest first. Default 25."),
      },
      annotations: READ_ONLY,
    },
    async ({ currency, xrayHoldingsLimit }) => {
      try {
        await prepareReads(db, userId);
        const view = await buildDiversificationView(deps, userId, { currency: currency ?? null });
        const limit = xrayHoldingsLimit ?? 25;
        return json({
          ...view,
          holdingsXray: view.holdingsXray.slice(0, limit),
          holdingsXrayTotal: view.holdingsXray.length,
        });
      } catch (err) {
        return failure(err);
      }
    },
  );

  server.registerTool(
    "get_goal",
    {
      title: "Financial goal",
      description:
        "The owner's passive-income or portfolio-value goal, if set, with the projection of when the current book and contributions reach it.",
      inputSchema: {},
      annotations: READ_ONLY,
    },
    async () => {
      try {
        await prepareReads(db, userId);
        return json(await buildGoalView(deps, userId));
      } catch (err) {
        return failure(err);
      }
    },
  );

  server.registerTool(
    "list_transactions",
    {
      title: "Transactions",
      description:
        "The ledger: buys, sells, dividends and other entries as recorded, newest first, in the currency each was entered in.",
      inputSchema: {
        symbol: z.string().min(1).max(40).optional().describe("Only this ticker."),
        type: z
          .string()
          .min(1)
          .max(40)
          .optional()
          .describe("Only this type, e.g. buy, sell, dividend."),
        from: isoDate.optional().describe("First trade date, inclusive."),
        to: isoDate.optional().describe("Last trade date, inclusive."),
        limit: z.number().int().min(1).max(1000).optional().describe("Default 200."),
      },
      annotations: READ_ONLY,
    },
    async ({ symbol, type, from, to, limit }) => {
      try {
        const wantedSymbol = symbol?.toUpperCase();
        const wantedType = type?.toLowerCase();
        const all = await buildTransactionRows(db, userId);
        const matching = all
          .filter(
            (r) =>
              (!wantedSymbol || r.symbol.toUpperCase() === wantedSymbol) &&
              (!wantedType || r.type.toLowerCase() === wantedType) &&
              (!from || r.tradeDate >= from) &&
              (!to || r.tradeDate <= to),
          )
          .reverse();
        const max = limit ?? 200;
        return json({
          total: matching.length,
          truncated: matching.length > max,
          transactions: matching.slice(0, max),
        });
      } catch (err) {
        return failure(err);
      }
    },
  );

  return server;
}
