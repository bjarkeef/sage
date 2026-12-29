/** Round axis steps: 1, 2, 2.5 or 5 times a power of ten. */
function niceStep(raw: number): number {
  const power = Math.pow(10, Math.floor(Math.log10(raw)));
  const lead = raw / power;
  const nice = lead <= 1 ? 1 : lead <= 2 ? 2 : lead <= 2.5 ? 2.5 : lead <= 5 ? 5 : 10;
  return nice * power;
}

/** Ticks that cover [lo, hi] in about `count` round steps. */
export function niceTicks(lo: number, hi: number, count = 4): number[] {
  if (!(hi > lo)) {
    // A flat series still needs a scale to sit in the middle of.
    const pad = Math.abs(hi) * 0.05 || 1;
    return niceTicks(lo - pad, hi + pad, count);
  }
  const step = niceStep((hi - lo) / count);
  const first = Math.floor(lo / step + 1e-9);
  const last = Math.ceil(hi / step - 1e-9);
  // Multiply rather than accumulate, or 0.1 steps drift.
  return Array.from({ length: last - first + 1 }, (_, i) =>
    Number(((first + i) * step).toPrecision(12)),
  );
}

/** Ticks for bars, which always start at zero. */
export function barTicks(max: number, count = 4): number[] {
  return max > 0 ? niceTicks(0, max, count) : [0, 1];
}

export interface AxisMoney {
  label: (tick: number) => string;
  /** "DKK", written once above the axis: on every tick it would crowd the plot.
   *  Null when the currency has a sign short enough to stay on the figures. */
  unit: string | null;
}

/** How a money axis writes its ticks: one scale for all of them, and as many
 *  decimals as it takes to tell neighbours apart. */
export function axisMoney(ticks: number[], currency: string): AxisMoney {
  const sign = new Intl.NumberFormat("en-US", { style: "currency", currency })
    .formatToParts(0)
    .find((p) => p.type === "currency")!.value;
  const short = sign.length === 1;
  const top = Math.max(...ticks.map(Math.abs));
  const [scale, suffix] = top >= 1e6 ? [1e6, "m"] : top >= 1e4 ? [1e3, "k"] : [1, ""];
  const exact = (decimals: number) =>
    ticks.every((t) => {
      const n = (t / scale) * 10 ** decimals;
      return Math.abs(n - Math.round(n)) < 1e-6;
    });
  const decimals = [0, 1, 2].find(exact) ?? 2;
  const number = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return {
    unit: short ? null : currency,
    label: (t) => {
      const figure = t === 0 ? "0" : `${number.format(Math.abs(t) / scale)}${suffix}`;
      return `${t < 0 ? "−" : ""}${short ? sign : ""}${figure}`;
    },
  };
}

/** The range a value axis covers. Never less than a fifth of the highest value,
 *  so a quiet month does not look like a storm, and from zero when the book
 *  grew from little. */
export function valueRange(values: number[]): [number, number] {
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  if (hi <= 0) return [lo, hi];
  if (lo < hi * 0.4) return [Math.min(0, lo), hi];
  const missing = Math.max(0, hi * 0.2 - (hi - lo));
  return [Math.max(0, lo - missing / 2), hi + missing / 2];
}
