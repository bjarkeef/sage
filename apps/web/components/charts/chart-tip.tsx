import type { ReactNode } from "react";

/** The readout over a chart. `x` is the mark it describes; the box is kept
 *  inside a plot of the given width. */
export function ChartTip({
  x,
  width,
  title,
  children,
}: {
  x: number;
  width: number;
  title: string;
  children: ReactNode;
}) {
  const half = 96;
  const left = Math.min(Math.max(x, half), Math.max(width - half, half));
  return (
    <div
      className="pointer-events-none absolute top-0 z-10 w-48 -translate-x-1/2 rounded-control bg-foreground px-4 py-3 text-xs text-background"
      style={{ left }}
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
