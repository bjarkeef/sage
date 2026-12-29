"use client";

import * as React from "react";
import { formatDate, formatMoneyWhole } from "../../lib/format";
import { axisMoney, niceTicks, valueRange } from "../../lib/nice-scale";
import { ChartTip, ChartTipRow } from "./chart-tip";
import { useWidth } from "./use-width";

export interface ValuePoint {
  date: string;
  value: number;
  invested: number;
}

const HEIGHT = 290;
const BOTTOM = 34;

/**
 * What the portfolio is worth against what was put in, with the gap shaded:
 * that gap is the gain. Drawn as SVG at the size of its card.
 */
export function ValueChart({ points, currency }: { points: ValuePoint[]; currency: string }) {
  const { ref, width } = useWidth<HTMLDivElement>(640);
  const [active, setActive] = React.useState<number | null>(null);

  const all = points.flatMap((p) => [p.value, p.invested]);
  const ticks = niceTicks(...valueRange(all));
  const axis = axisMoney(ticks, currency);
  const TOP = axis.unit ? 34 : 16;
  const lo = ticks[0]!;
  const hi = ticks.at(-1)!;
  const wide = width !== null && width >= 480;
  const last = points.at(-1)!;
  const investedLabel = formatMoneyWhole({ amount: String(last.invested), currency });
  const left = Math.ceil(Math.max(...ticks.map((t) => axis.label(t).length)) * 7.8) + 12;
  const right = wide ? Math.max(70, investedLabel.length * 7.8 + 16) : 8;

  const plot = Math.max(1, (width ?? 0) - left - right);
  const x = (i: number) => left + (plot * i) / Math.max(1, points.length - 1);
  const y = (v: number) => TOP + (HEIGHT - TOP - BOTTOM) * (1 - (v - lo) / (hi - lo));
  const line = (key: "value" | "invested") =>
    points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(p[key]).toFixed(1)}`).join("");
  const area = `${line("value")}${[...points]
    .reverse()
    .map((p, i) => `L${x(points.length - 1 - i).toFixed(1)} ${y(p.invested).toFixed(1)}`)
    .join("")}Z`;

  // The two end labels name their lines, so they may not sit on each other.
  const valueY = y(last.value);
  let investedY = y(last.invested);
  if (Math.abs(investedY - valueY) < 24) investedY = valueY + (investedY >= valueY ? 24 : -40);

  function at(clientX: number, target: Element) {
    const box = target.getBoundingClientRect();
    const i = Math.round(((clientX - box.left) / Math.max(1, box.width)) * (points.length - 1));
    setActive(Math.min(points.length - 1, Math.max(0, i)));
  }

  function move(event: React.KeyboardEvent) {
    if (event.key === "Escape") return setActive(null);
    const step = Math.max(1, Math.round(points.length / 24));
    const by = event.key === "ArrowRight" ? step : event.key === "ArrowLeft" ? -step : 0;
    if (by === 0) return;
    event.preventDefault();
    setActive((i) => Math.min(points.length - 1, Math.max(0, (i ?? points.length - 1) + by)));
  }

  const hovered = active === null ? null : points[active]!;
  const money = (n: number) => formatMoneyWhole({ amount: n.toFixed(2), currency });
  const middle = Math.floor((points.length - 1) / 2);
  const axisDate = (iso: string) =>
    new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", {
      month: "short",
      timeZone: "UTC",
      // Under three months, "Oct 2026" three times says nothing.
      ...(points.length > 0 &&
      Date.parse(last.date) - Date.parse(points[0]!.date) < 100 * 86_400_000
        ? { day: "numeric" }
        : { year: "numeric" }),
    });

  return (
    <div>
      <div
        ref={ref}
        role="group"
        aria-label={`Portfolio value from ${formatDate(points[0]!.date, { year: "always" })}, ${money(points[0]!.value)}, to ${formatDate(last.date, { year: "always" })}, ${money(last.value)}. Use the left and right arrow keys to read a day.`}
        tabIndex={0}
        onKeyDown={move}
        onBlur={() => setActive(null)}
        className="relative rounded-control focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        style={{ height: HEIGHT }}
      >
        {width !== null && (
          <svg width={width} height={HEIGHT} aria-hidden className="block overflow-visible text-xs">
            <path d={area} fill="var(--chart-area)" />
            {axis.unit && (
              <text x={left - 12} y={TOP - 14} textAnchor="end" fill="var(--muted-foreground)">
                {axis.unit}
              </text>
            )}
            {ticks.map((t) => (
              <g key={t}>
                <line x1={left} x2={width - right} y1={y(t)} y2={y(t)} stroke="var(--hairline)" />
                <text x={left - 12} y={y(t) + 5} textAnchor="end" fill="var(--muted-foreground)">
                  {axis.label(t)}
                </text>
              </g>
            ))}
            <path
              d={line("invested")}
              fill="none"
              stroke="var(--chart-comparison-1)"
              strokeWidth={2}
              strokeLinejoin="round"
            />
            <path
              d={line("value")}
              fill="none"
              stroke="var(--chart-line)"
              strokeWidth={2.25}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            {hovered ? (
              <>
                <line
                  x1={x(active!)}
                  x2={x(active!)}
                  y1={TOP}
                  y2={HEIGHT - BOTTOM}
                  stroke="var(--link-rule)"
                />
                <circle
                  cx={x(active!)}
                  cy={y(hovered.invested)}
                  r={4}
                  fill="var(--chart-comparison-1)"
                  stroke="var(--card)"
                  strokeWidth={2}
                />
              </>
            ) : null}
            <circle
              cx={x(active ?? points.length - 1)}
              cy={y((hovered ?? last).value)}
              r={5}
              fill="var(--chart-line)"
              stroke="var(--card)"
              strokeWidth={2}
            />
            {wide && (
              <>
                <text
                  x={width - right + 14}
                  y={valueY + 5}
                  fontWeight={600}
                  fill="var(--foreground)"
                >
                  Value
                </text>
                <text x={width - right + 14} y={investedY + 5} fill="var(--muted-foreground)">
                  <tspan fontWeight={600} fill="var(--foreground)">
                    Invested
                  </tspan>
                  <tspan x={width - right + 14} dy={19}>
                    {investedLabel}
                  </tspan>
                </text>
              </>
            )}
            {(
              [
                [0, "start"],
                ...(wide ? ([[middle, "middle"]] as const) : []),
                [points.length - 1, "end"],
              ] as const
            ).map(([i, anchor]) => (
              <text
                key={anchor}
                x={x(i)}
                y={HEIGHT - 8}
                textAnchor={anchor}
                fill="var(--muted-foreground)"
              >
                {axisDate(points[i]!.date)}
              </text>
            ))}
            <rect
              data-testid="value-chart-hit"
              x={left}
              y={0}
              width={plot}
              height={HEIGHT}
              fill="transparent"
              onPointerMove={(e) => at(e.clientX, e.currentTarget)}
              onPointerDown={(e) => at(e.clientX, e.currentTarget)}
              onPointerLeave={() => setActive(null)}
            />
          </svg>
        )}
        {hovered && width !== null && (
          <ChartTip
            x={x(active!)}
            width={width}
            title={formatDate(hovered.date, { year: "always" })}
          >
            <ChartTipRow label="Value" value={money(hovered.value)} />
            <ChartTipRow label="Invested" value={money(hovered.invested)} />
            <ChartTipRow
              label={hovered.value < hovered.invested ? "Loss" : "Gain"}
              value={money(Math.abs(hovered.value - hovered.invested))}
            />
          </ChartTip>
        )}
        <p className="sr-only" aria-live="polite">
          {hovered &&
            `${formatDate(hovered.date, { year: "always" })}: worth ${money(hovered.value)}, invested ${money(hovered.invested)}`}
        </p>
      </div>
      {width !== null && !wide && (
        <div className="mt-2 flex gap-5 text-xs text-muted-foreground" aria-hidden>
          <span className="inline-flex items-center gap-2">
            <i className="h-0.5 w-4 bg-chart-line" />
            Value
          </span>
          <span className="inline-flex items-center gap-2">
            <i className="h-0.5 w-4 bg-chart-comparison-1" />
            Invested
          </span>
        </div>
      )}
    </div>
  );
}
