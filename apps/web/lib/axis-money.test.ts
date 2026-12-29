import { describe, expect, it } from "vitest";
import { axisMoney, valueRange } from "./nice-scale";

const labels = (ticks: number[], currency: string) => ticks.map(axisMoney(ticks, currency).label);

describe("axisMoney", () => {
  it("keeps a one-character sign on the figures", () => {
    expect(labels([0, 200, 400], "EUR")).toEqual(["€0", "€200", "€400"]);
    expect(axisMoney([0, 200], "EUR").unit).toBeNull();
  });

  it("moves a currency code off the figures", () => {
    expect(labels([480_000, 500_000, 520_000], "DKK")).toEqual(["480k", "500k", "520k"]);
    expect(axisMoney([0, 200], "DKK").unit).toBe("DKK");
  });

  it("uses as many decimals as it takes to tell neighbours apart", () => {
    expect(labels([1_000_000, 1_050_000, 1_100_000], "EUR")).toEqual([
      "€1.00m",
      "€1.05m",
      "€1.10m",
    ]);
    expect(labels([10_000, 12_500, 15_000], "EUR")).toEqual(["€10.0k", "€12.5k", "€15.0k"]);
  });
});

describe("valueRange", () => {
  it("spans at least a fifth of the highest value, centred on the data", () => {
    expect(valueRange([99, 101])).toEqual([89.9, 110.1]);
  });

  it("leaves a range that is wide enough alone", () => {
    expect(valueRange([55, 70])).toEqual([55, 70]);
  });

  it("starts at zero when the book grew from little", () => {
    expect(valueRange([10, 100])).toEqual([0, 100]);
  });
});
