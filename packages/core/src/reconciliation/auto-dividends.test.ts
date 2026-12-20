import { describe, it, expect } from "vitest";
import { Decimal } from "../money/decimal";
import { Money } from "../money/money";
import type { PositionTransaction } from "../portfolio/positions";
import type { DividendHistoryRow } from "../portfolio/dividends";
import {
  planAutoDividends,
  excludeMatchedInFlight,
  supersededAutoDividends,
  redatedAutoDividends,
} from "./auto-dividends";

const TODAY = "2026-07-16";

function buy(
  symbol: string,
  quantity: string,
  tradeDate: string,
  ccy = "USD",
): PositionTransaction {
  return {
    symbol,
    type: "buy",
    quantity: new Decimal(quantity),
    price: Money.of("10", ccy),
    tradeDate: new Date(`${tradeDate}T00:00:00Z`),
  };
}

function sell(
  symbol: string,
  quantity: string,
  tradeDate: string,
  ccy = "USD",
): PositionTransaction {
  return { ...buy(symbol, quantity, tradeDate, ccy), type: "sell" };
}

function divTx(symbol: string, tradeDate: string, ccy = "USD"): PositionTransaction {
  return {
    symbol,
    type: "dividend",
    quantity: new Decimal("100"),
    price: Money.of("0.46", ccy),
    tradeDate: new Date(`${tradeDate}T00:00:00Z`),
  };
}

function div(
  symbol: string,
  exDate: string,
  paymentDate: string | null,
  amountPerShare = "0.46",
  currency = "USD",
): DividendHistoryRow {
  return { symbol, exDate, amountPerShare, currency, paymentDate };
}

describe("planAutoDividends", () => {
  it("plans a dividend for a held position whose payment date has passed", () => {
    const plan = planAutoDividends({
      transactions: [buy("KO", "100", "2026-01-01")],
      dividends: [div("KO", "2026-03-01", "2026-03-15")],
      ledger: [],
      today: TODAY,
    });
    expect(plan).toEqual([
      {
        symbol: "KO",
        exDate: "2026-03-01",
        tradeDate: "2026-03-15",
        quantity: "100",
        price: "0.46",
        currency: "USD",
      },
    ]);
  });

  it("excludes in-flight dividends (payment date still ahead)", () => {
    const plan = planAutoDividends({
      transactions: [buy("KO", "100", "2026-01-01")],
      dividends: [div("KO", "2026-07-10", "2026-08-01")],
      ledger: [],
      today: TODAY,
    });
    expect(plan).toEqual([]);
  });

  it("falls back to exDate as the cash date when paymentDate is null", () => {
    const plan = planAutoDividends({
      transactions: [buy("KO", "100", "2026-01-01")],
      dividends: [div("KO", "2026-03-01", null)],
      ledger: [],
      today: TODAY,
    });
    expect(plan[0]!.tradeDate).toBe("2026-03-01");
  });

  it("skips positions sold out before the ex-date, keeps those sold after", () => {
    const plan = planAutoDividends({
      transactions: [
        buy("KO", "100", "2026-01-01"),
        sell("KO", "100", "2026-02-15"), // gone before 2026-03-01 ex-date
        buy("O", "50", "2026-01-01"),
        sell("O", "50", "2026-03-10"), // still held on 2026-03-01 ex-date
      ],
      dividends: [div("KO", "2026-03-01", "2026-03-15"), div("O", "2026-03-01", "2026-03-15")],
      ledger: [],
      today: TODAY,
    });
    expect(plan.map((p) => p.symbol)).toEqual(["O"]);
    expect(plan[0]!.quantity).toBe("50");
  });

  it("applies splits to the held quantity", () => {
    const plan = planAutoDividends({
      transactions: [
        buy("NVDA", "10", "2026-01-01"),
        { ...buy("NVDA", "4", "2026-02-01"), type: "split" }, // 4:1 → 40 shares
      ],
      dividends: [div("NVDA", "2026-03-01", "2026-03-15", "0.01")],
      ledger: [],
      today: TODAY,
    });
    expect(plan[0]!.quantity).toBe("40");
  });

  it("skips ledger entries — including tombstones", () => {
    const plan = planAutoDividends({
      transactions: [buy("KO", "100", "2026-01-01")],
      dividends: [div("KO", "2026-03-01", "2026-03-15"), div("KO", "2026-06-01", "2026-06-15")],
      ledger: [{ symbol: "KO", exDate: "2026-03-01" }],
      today: TODAY,
    });
    expect(plan.map((p) => p.exDate)).toEqual(["2026-06-01"]);
  });

  it("skips dividends matched by an existing dividend transaction within ±10 days", () => {
    const plan = planAutoDividends({
      transactions: [buy("KO", "100", "2026-01-01"), divTx("KO", "2026-03-18")], // 3 days off pay date
      dividends: [div("KO", "2026-03-01", "2026-03-15")],
      ledger: [],
      today: TODAY,
    });
    expect(plan).toEqual([]);
  });

  it("does NOT match a dividend transaction 11+ days away", () => {
    const plan = planAutoDividends({
      transactions: [buy("KO", "100", "2026-01-01"), divTx("KO", "2026-03-26")], // 11 days off
      dividends: [div("KO", "2026-03-01", "2026-03-15")],
      ledger: [],
      today: TODAY,
    });
    expect(plan).toHaveLength(1);
  });

  it("matches one-to-one for monthly payers: one recorded payment cannot satisfy two dividends", () => {
    // O pays monthly; user recorded only the April payment. The recorded tx
    // (Apr 16) is within 10 days of ONLY the April dividend; but even if two
    // provider dividends fell inside one window, nearest-first one-to-one
    // pairing must leave the other unmatched.
    const plan = planAutoDividends({
      transactions: [buy("O", "50", "2026-01-01"), divTx("O", "2026-04-16")],
      dividends: [
        div("O", "2026-04-01", "2026-04-15", "0.27"),
        div("O", "2026-05-01", "2026-05-15", "0.27"),
      ],
      ledger: [],
      today: TODAY,
    });
    expect(plan.map((p) => p.exDate)).toEqual(["2026-05-01"]);
  });

  it("pairs nearest-first when one transaction sits between two dividends", () => {
    // Tx on Apr 20: 5 days from Apr 15 payment, 25 from May 15 → pairs with April.
    const plan = planAutoDividends({
      transactions: [buy("O", "50", "2026-01-01"), divTx("O", "2026-04-20")],
      dividends: [
        div("O", "2026-04-01", "2026-04-15", "0.27"),
        div("O", "2026-05-01", "2026-05-15", "0.27"),
      ],
      ledger: [],
      today: TODAY,
    });
    expect(plan.map((p) => p.exDate)).toEqual(["2026-05-01"]);
  });

  it("returns rows sorted by symbol then exDate (deterministic)", () => {
    const plan = planAutoDividends({
      transactions: [buy("KO", "100", "2025-01-01"), buy("AAPL", "10", "2025-01-01")],
      dividends: [
        div("KO", "2026-06-01", "2026-06-15"),
        div("AAPL", "2026-02-01", "2026-02-15", "0.25"),
        div("KO", "2026-03-01", "2026-03-15"),
      ],
      ledger: [],
      today: TODAY,
    });
    expect(plan.map((p) => `${p.symbol}|${p.exDate}`)).toEqual([
      "AAPL|2026-02-01",
      "KO|2026-03-01",
      "KO|2026-06-01",
    ]);
  });

  it("ignores dividends for symbols never transacted", () => {
    const plan = planAutoDividends({
      transactions: [buy("KO", "100", "2026-01-01")],
      dividends: [div("MSFT", "2026-03-01", "2026-03-15")],
      ledger: [],
      today: TODAY,
    });
    expect(plan).toEqual([]);
  });

  it("resolves multi-way contention nearest-first", () => {
    // One recorded tx sits within ±10 days of BOTH dividends (2 days from the
    // first's cash date, 6 from the second's; the second's ex-date is still 4
    // days ahead, outside the ex-date slack). Nearest-first pairing must claim
    // the closer one, leaving only the farther dividend in the plan.
    const plan = planAutoDividends({
      transactions: [buy("KO", "100", "2026-01-01"), divTx("KO", "2026-04-12")],
      dividends: [div("KO", "2026-04-05", "2026-04-10"), div("KO", "2026-04-16", "2026-04-18")],
      ledger: [],
      today: TODAY,
    });
    expect(plan.map((p) => p.exDate)).toEqual(["2026-04-16"]);
  });

  it("recognises a payment the broker booked at its ex-date, weeks before the cash", () => {
    // Brokers book a dividend near its ex-date; the provider's cash date is
    // ~3 weeks later. Matching on the cash date alone missed it, and the
    // reconciler added the same payment a second time.
    const plan = planAutoDividends({
      transactions: [buy("KO", "100", "2026-01-01"), divTx("KO", "2026-03-01")],
      dividends: [div("KO", "2026-03-01", "2026-03-22")],
      ledger: [],
      today: TODAY,
    });
    expect(plan).toEqual([]);
  });

  it("keeps a monthly payer's ex-date bookings on their own months", () => {
    const plan = planAutoDividends({
      transactions: [
        buy("O", "50", "2026-01-01"),
        divTx("O", "2026-04-01"),
        divTx("O", "2026-05-01"),
      ],
      dividends: [
        div("O", "2026-04-01", "2026-04-22", "0.27"),
        div("O", "2026-05-01", "2026-05-22", "0.27"),
        div("O", "2026-06-01", "2026-06-22", "0.27"),
      ],
      ledger: [],
      today: TODAY,
    });
    expect(plan.map((p) => p.exDate)).toEqual(["2026-06-01"]);
  });

  it("tolerates a provider ex-date up to a week after the broker's (a secondary listing)", () => {
    // A monthly fund the broker books on its own ex-date, a week before the
    // listing's ex-date the provider reports — each month to its own payment.
    const plan = planAutoDividends({
      transactions: [
        buy("O", "50", "2026-01-01"),
        divTx("O", "2026-04-07"),
        divTx("O", "2026-05-08"),
      ],
      dividends: [
        div("O", "2026-04-14", "2026-05-05", "0.27"),
        div("O", "2026-05-14", "2026-06-04", "0.27"),
      ],
      ledger: [],
      today: TODAY,
    });
    expect(plan).toEqual([]);
  });

  it("tolerates a provider ex-date a day or two after the broker's", () => {
    const plan = planAutoDividends({
      transactions: [buy("KO", "100", "2026-01-01"), divTx("KO", "2026-05-14")],
      dividends: [div("KO", "2026-05-15", "2026-06-05")],
      ledger: [],
      today: TODAY,
    });
    expect(plan).toEqual([]);
  });

  it("never pairs a booking with an ex-date still ahead of it", () => {
    // Booked 12 days before the next ex-date and 20 days after the previous
    // payment: it belongs to neither, so neither is claimed.
    const plan = planAutoDividends({
      transactions: [buy("KO", "100", "2026-01-01"), divTx("KO", "2026-05-20")],
      dividends: [div("KO", "2026-04-01", "2026-04-30"), div("KO", "2026-06-01", "2026-06-20")],
      ledger: [],
      today: TODAY,
    });
    expect(plan.map((p) => p.exDate)).toEqual(["2026-04-01", "2026-06-01"]);
  });

  it("pairs a semiannual payment the broker booked weeks after the provider's pay date", () => {
    // Providers estimate some pay dates a month early; the broker's booking is
    // the payment, and a second copy would count it twice.
    const plan = planAutoDividends({
      transactions: [buy("HALFCO", "100", "2024-12-02"), divTx("HALFCO", "2025-11-03", "GBP")],
      dividends: [
        div("HALFCO", "2025-03-06", "2025-03-27", "0.25", "GBP"),
        div("HALFCO", "2025-09-04", "2025-09-29", "0.35", "GBP"),
      ],
      ledger: [],
      today: TODAY,
    });
    expect(plan.map((p) => p.exDate)).toEqual(["2025-03-06"]);
  });

  it("pairs an annual payment booked eighteen days after the provider's pay date", () => {
    const plan = planAutoDividends({
      transactions: [buy("YEARCO", "5", "2024-01-03"), divTx("YEARCO", "2025-06-22", "EUR")],
      dividends: [
        div("YEARCO", "2024-05-15", "2024-06-05", "1.80", "EUR"),
        div("YEARCO", "2025-05-14", "2025-06-04", "1.95", "EUR"),
      ],
      ledger: [],
      today: TODAY,
    });
    expect(plan.map((p) => p.exDate)).toEqual(["2024-05-15"]);
  });

  it("keeps a monthly payer's window at ten days after the pay date", () => {
    // Thirteen days late is a quarter of nothing for a monthly payer: the
    // booking may be next month's, so neither payment is assumed booked.
    const plan = planAutoDividends({
      transactions: [buy("O", "100", "2026-01-01"), divTx("O", "2026-03-23")],
      dividends: [
        div("O", "2026-03-01", "2026-03-10", "0.27"),
        div("O", "2026-04-01", "2026-04-10", "0.27"),
      ],
      ledger: [],
      today: TODAY,
    });
    expect(plan.map((p) => p.exDate)).toEqual(["2026-03-01", "2026-04-01"]);
  });

  it("keeps the ten-day window for a payment with no neighbour to size it", () => {
    const plan = planAutoDividends({
      transactions: [buy("KO", "100", "2026-01-01"), divTx("KO", "2026-04-15")],
      dividends: [div("KO", "2026-03-01", "2026-03-15")],
      ledger: [],
      today: TODAY,
    });
    expect(plan.map((p) => p.exDate)).toEqual(["2026-03-01"]);
  });

  it("matches at exactly the 10-day boundary", () => {
    const plan = planAutoDividends({
      transactions: [buy("KO", "100", "2026-01-01"), divTx("KO", "2026-03-25")], // exactly 10 days
      dividends: [div("KO", "2026-03-01", "2026-03-15")],
      ledger: [],
      today: TODAY,
    });
    expect(plan).toEqual([]);
  });
});

describe("excludeMatchedInFlight", () => {
  function inFlightRow(
    symbol: string,
    exDate: string,
    paymentDate: string | null = null,
  ): { symbol: string; exDate: string; paymentDate: string | null } {
    return { symbol, exDate, paymentDate };
  }

  it("excludes an in-flight row that pairs with a received row within 10 days", () => {
    // Ledger booked cash 3 days before the provider's expected payment date —
    // broker credited early. Must not ALSO count as forward income.
    const out = excludeMatchedInFlight(
      [inFlightRow("KO", "2026-06-01", "2026-07-20")],
      [{ symbol: "KO", cashDate: "2026-07-17" }],
    );
    expect(out).toEqual([]);
  });

  it("keeps an in-flight row with no received row for its symbol", () => {
    const out = excludeMatchedInFlight(
      [inFlightRow("KO", "2026-06-01", "2026-07-20")],
      [{ symbol: "MSFT", cashDate: "2026-07-17" }],
    );
    expect(out).toHaveLength(1);
  });

  it("keeps an in-flight row more than 10 days from any received row", () => {
    const out = excludeMatchedInFlight(
      [inFlightRow("KO", "2026-06-01", "2026-07-20")],
      [{ symbol: "KO", cashDate: "2026-07-05" }], // 15 days away
    );
    expect(out).toHaveLength(1);
  });

  it("falls back to exDate when paymentDate is null", () => {
    const out = excludeMatchedInFlight(
      [inFlightRow("KO", "2026-07-18", null)],
      [{ symbol: "KO", cashDate: "2026-07-20" }], // 2 days from exDate
    );
    expect(out).toEqual([]);
  });

  it("is one-to-one: one received row cannot clear two in-flight rows", () => {
    const out = excludeMatchedInFlight(
      [inFlightRow("O", "2026-04-01", "2026-04-15"), inFlightRow("O", "2026-05-01", "2026-05-15")],
      [{ symbol: "O", cashDate: "2026-04-16" }],
    );
    // Nearest pairing claims the April row; May survives.
    expect(out.map((r) => r.exDate)).toEqual(["2026-05-01"]);
  });

  it("excludes an in-flight payment the broker already booked at its ex-date", () => {
    const out = excludeMatchedInFlight(
      [inFlightRow("KO", "2026-07-10", "2026-07-31")],
      [{ symbol: "KO", cashDate: "2026-07-10" }],
    );
    expect(out).toEqual([]);
  });

  it("scopes matching to the same symbol only", () => {
    const out = excludeMatchedInFlight(
      [inFlightRow("KO", "2026-06-01", "2026-07-20")],
      [
        { symbol: "KO", cashDate: "2026-08-15" },
        { symbol: "FIZZCO", cashDate: "2026-07-19" },
      ],
    );
    expect(out).toHaveLength(1); // KO's own received row is 26 days away — no match
  });
});

describe("supersededAutoDividends", () => {
  it("names the auto-added payments a broker booking already covers", () => {
    const out = supersededAutoDividends({
      dividends: [div("KO", "2026-03-01", "2026-03-22"), div("KO", "2026-06-01", "2026-06-22")],
      booked: [{ symbol: "KO", tradeDate: "2026-03-02" }],
      auto: [
        { symbol: "KO", exDate: "2026-03-01", transactionId: "t-mar" },
        { symbol: "KO", exDate: "2026-06-01", transactionId: "t-jun" },
      ],
    });
    expect(out).toEqual(["t-mar"]);
  });

  it("lets one booking cover one payment only", () => {
    const out = supersededAutoDividends({
      dividends: [
        div("O", "2026-04-01", "2026-04-22", "0.27"),
        div("O", "2026-05-01", "2026-05-22", "0.27"),
      ],
      booked: [{ symbol: "O", tradeDate: "2026-04-24" }],
      auto: [
        { symbol: "O", exDate: "2026-04-01", transactionId: "t-apr" },
        { symbol: "O", exDate: "2026-05-01", transactionId: "t-may" },
      ],
    });
    expect(out).toEqual(["t-apr"]);
  });

  it("removes an auto-added payment the broker booked weeks after the provider's pay date", () => {
    const out = supersededAutoDividends({
      dividends: [
        div("HALFCO", "2025-03-06", "2025-03-27", "0.25", "GBP"),
        div("HALFCO", "2025-09-04", "2025-09-29", "0.35", "GBP"),
      ],
      booked: [
        { symbol: "HALFCO", tradeDate: "2025-04-02" },
        { symbol: "HALFCO", tradeDate: "2025-11-03" },
      ],
      auto: [{ symbol: "HALFCO", exDate: "2025-09-04", transactionId: "t-autumn" }],
    });
    expect(out).toEqual(["t-autumn"]);
  });

  it("scopes to the symbol", () => {
    const out = supersededAutoDividends({
      dividends: [div("KO", "2026-03-01", "2026-03-22")],
      booked: [{ symbol: "MSFT", tradeDate: "2026-03-01" }],
      auto: [{ symbol: "KO", exDate: "2026-03-01", transactionId: "t" }],
    });
    expect(out).toEqual([]);
  });
});

describe("redatedAutoDividends", () => {
  it("moves an auto-added payment to the cash date the history now gives", () => {
    const out = redatedAutoDividends({
      dividends: [div("KO", "2026-03-01", "2026-03-15"), div("KO", "2026-06-01", "2026-06-15")],
      auto: [
        { symbol: "KO", exDate: "2026-03-01", transactionId: "t-mar", tradeDate: "2026-03-22" },
        { symbol: "KO", exDate: "2026-06-01", transactionId: "t-jun", tradeDate: "2026-06-15" },
      ],
      today: TODAY,
    });
    expect(out).toEqual([{ transactionId: "t-mar", tradeDate: "2026-03-15" }]);
  });

  it("never moves a payment to a date still to come", () => {
    const out = redatedAutoDividends({
      dividends: [div("O", "2026-07-01", "2026-07-20")],
      auto: [
        { symbol: "O", exDate: "2026-07-01", transactionId: "t-jul", tradeDate: "2026-07-14" },
      ],
      today: TODAY,
    });
    expect(out).toEqual([]);
  });

  it("leaves a row alone when its dividend is no longer in the history", () => {
    const out = redatedAutoDividends({
      dividends: [],
      auto: [
        { symbol: "O", exDate: "2026-04-01", transactionId: "t-apr", tradeDate: "2026-04-22" },
      ],
      today: TODAY,
    });
    expect(out).toEqual([]);
  });

  it("falls back to the ex-date as cash date, as booking does", () => {
    const out = redatedAutoDividends({
      dividends: [div("O", "2026-04-01", null)],
      auto: [
        { symbol: "O", exDate: "2026-04-01", transactionId: "t-apr", tradeDate: "2026-04-22" },
      ],
      today: TODAY,
    });
    expect(out).toEqual([{ transactionId: "t-apr", tradeDate: "2026-04-01" }]);
  });
});
