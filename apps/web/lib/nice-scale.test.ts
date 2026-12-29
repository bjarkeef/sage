import { describe, expect, it } from "vitest";
import { barTicks, niceTicks } from "./nice-scale";

describe("niceTicks", () => {
  it("covers the range in round steps", () => {
    expect(niceTicks(61_200, 79_140)).toEqual([60_000, 65_000, 70_000, 75_000, 80_000]);
  });

  it("does not drift on fractional steps", () => {
    expect(niceTicks(0, 0.4)).toEqual([0, 0.1, 0.2, 0.3, 0.4]);
  });

  it("gives a flat series room on both sides", () => {
    const ticks = niceTicks(100, 100);
    expect(ticks[0]).toBeLessThan(100);
    expect(ticks.at(-1)).toBeGreaterThan(100);
  });
});

describe("barTicks", () => {
  it("starts at zero and reaches past the tallest bar", () => {
    const ticks = barTicks(481);
    expect(ticks[0]).toBe(0);
    expect(ticks.at(-1)).toBeGreaterThanOrEqual(481);
  });

  it("survives a book with no income", () => {
    expect(barTicks(0)).toEqual([0, 1]);
  });
});
