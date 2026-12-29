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
