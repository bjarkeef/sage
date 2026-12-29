import type { ReactNode } from "react";

const BOX = 236;

/** The readout beside a mark at `x`, `clear` pixels away from its centre so it
 *  does not cover what it describes. It flips at the edge of the plot. */
export function ChartTip({
  x,
  width,
  title,
  clear = 14,
  children,
}: {
  x: number;
  width: number;
  title: string;
  clear?: number;
  children: ReactNode;
}) {
  const right = x + clear;
  const left =
    right + BOX <= width ? right : Math.min(Math.max(0, x - clear - BOX), Math.max(0, width - BOX));
  return (
    <div
      className="pointer-events-none absolute top-0 z-10 rounded-control bg-foreground px-4 py-3 text-xs text-background"
      style={{ left, width: BOX }}
    >
      <div className="font-semibold">{title}</div>
      {children}
    </div>
  );
}

export function ChartTipRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3 tabular-nums">
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}
