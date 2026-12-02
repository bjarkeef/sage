import { describe, it, expect } from "vitest";
import type { PriceBar } from "@sage/provider-interface";
import { DEMO_HOLDINGS, DEMO_PLAN, planTrades, tradeMonths } from "./seed";
import { FIXED_RATES, fakeBars } from "./fixtures";

const today = new Date("2026-12-02T10:00:00Z");

function plan(at = today) {
  const bars = new Map<string, PriceBar[]>(
    DEMO_HOLDINGS.map((h) => [
      h.symbol,
      fakeBars(h.symbol, h.currency, "2021-12-01", "2026-12-01"),
    ]),
  );
  return planTrades(DEMO_HOLDINGS, bars, (_d, c) => FIXED_RATES[c] ?? null, at);
}

describe("tradeMonths", () => {
  it("runs from the start month up to, not including, the current month", () => {
    const months = tradeMonths("2022-01", today);
    expect(months[0]).toBe("2022-01");
    expect(months.at(-1)).toBe("2026-11");
    expect(months).toHaveLength(59);
  });

  it("is empty when the current month is the start month", () => {
    expect(tradeMonths("2022-01", new Date("2022-01-20T00:00:00Z"))).toEqual([]);
  });
});

describe("planTrades", () => {
  it("targets add up to the whole portfolio", () => {
    expect(DEMO_HOLDINGS.reduce((s, h) => s + h.targetPct, 0)).toBe(100);
  });

  it("buys every holding in the first month and at most two a month after", () => {
    const trades = plan();
    const first = trades.filter((t) => t.tradeDate.startsWith("2022-01"));
    expect(new Set(first.map((t) => t.symbol)).size).toBe(DEMO_HOLDINGS.length);
    const perMonth = new Map<string, number>();
    for (const t of trades) {
      if (t.type !== "buy" || t.tradeDate.startsWith("2022-01")) continue;
      const m = t.tradeDate.slice(0, 7);
      perMonth.set(m, (perMonth.get(m) ?? 0) + 1);
    }
    expect(Math.max(...perMonth.values())).toBeLessThanOrEqual(DEMO_PLAN.buysPerMonth);
    // Every month after the first gets new money invested.
    expect(perMonth.size).toBe(tradeMonths(DEMO_PLAN.start, today).length - 1);
  });

  it("trades only on bar dates, on or after the trade day, never today or later", () => {
    for (const t of plan()) {
      expect(Number(t.tradeDate.slice(8))).toBeGreaterThanOrEqual(DEMO_PLAN.tradeDay);
      expect(t.tradeDate < "2026-12-02").toBe(true);
      const dow = new Date(`${t.tradeDate}T00:00:00Z`).getUTCDay();
      expect(dow).not.toBe(0);
      expect(dow).not.toBe(6);
    }
  });

  it("never spends more than was put in", () => {
    const trades = plan();
    const months = tradeMonths(DEMO_PLAN.start, today).length;
    const contributed = DEMO_PLAN.lumpSumEur + DEMO_PLAN.monthlyEur * (months - 1);
    let spent = 0;
    for (const t of trades) {
      const eur = (t.quantity * Number(t.price)) / FIXED_RATES[t.currency]!;
      spent += t.type === "buy" ? eur : -eur;
    }
    expect(spent).toBeLessThanOrEqual(contributed + 0.01);
    // and does not sit on most of it either
    expect(spent).toBeGreaterThan(contributed * 0.95);
  });

  it("trims a third of the position once, and never sells more than is held", () => {
    const trades = plan();
    const sells = trades.filter((t) => t.type === "sell");
    expect(sells).toHaveLength(1);
    expect(sells[0]!.symbol).toBe(DEMO_PLAN.trim.symbol);
    expect(sells[0]!.tradeDate.startsWith(DEMO_PLAN.trim.month)).toBe(true);
    const heldBefore = trades
      .filter((t) => t.symbol === DEMO_PLAN.trim.symbol && t.tradeDate < sells[0]!.tradeDate)
      .reduce((s, t) => s + (t.type === "buy" ? t.quantity : -t.quantity), 0);
    expect(sells[0]!.quantity).toBe(Math.floor(heldBefore / 3));
  });

  it("is deterministic, and a later reset only adds the months that closed since", () => {
    expect(plan()).toEqual(plan());
    const earlier = plan(new Date("2026-10-15T00:00:00Z"));
    expect(plan().slice(0, earlier.length)).toEqual(earlier);
  });

  it("uses whole shares in the listing currency at the bar's close", () => {
    for (const t of plan()) {
      expect(Number.isInteger(t.quantity)).toBe(true);
      expect(t.quantity).toBeGreaterThan(0);
      expect(t.currency).toBe(DEMO_HOLDINGS.find((h) => h.symbol === t.symbol)!.currency);
    }
  });
});
