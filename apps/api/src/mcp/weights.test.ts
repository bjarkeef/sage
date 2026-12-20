import { describe, expect, it } from "vitest";
import { withWeights } from "./weights";

const usd = (amount: string) => ({ amount, currency: "USD" });

describe("withWeights", () => {
  it("gives each position its fraction of the book's market value", () => {
    const out = withWeights([
      { symbol: "AAPL", marketValue: usd("750") },
      { symbol: "KO", marketValue: usd("250") },
    ]);
    expect(out.map((p) => p.weight)).toEqual([0.75, 0.25]);
    expect(out[0]!.symbol).toBe("AAPL");
  });

  it("leaves an unpriced position without a weight and out of the total", () => {
    const out = withWeights([
      { symbol: "AAPL", marketValue: usd("300") },
      { symbol: "KO", marketValue: null },
    ]);
    expect(out.map((p) => p.weight)).toEqual([1, null]);
  });

  it("states no weight when market values span currencies with no rate between them", () => {
    const out = withWeights([
      { symbol: "AAPL", marketValue: usd("300") },
      { symbol: "THAMES.L", marketValue: { amount: "300", currency: "GBP" } },
    ]);
    expect(out.map((p) => p.weight)).toEqual([null, null]);
  });

  it("rounds to six places", () => {
    const out = withWeights([
      { symbol: "A", marketValue: usd("1") },
      { symbol: "B", marketValue: usd("2") },
    ]);
    expect(out.map((p) => p.weight)).toEqual([0.333333, 0.666667]);
  });

  it("handles an empty book", () => {
    expect(withWeights([])).toEqual([]);
  });
});
