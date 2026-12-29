"use client";

import * as React from "react";
import { axisMoney, barTicks } from "../../lib/nice-scale";
import { formatMoney, formatMoneyWhole } from "../../lib/format";
import type { IncomeMonth } from "../../lib/home";
import { CERTAINTY_FILL, CERTAINTY_LABEL, CERTAINTY_LINE, type Cert } from "./certainty-bars";
import { ChartTip, ChartTipRow } from "./chart-tip";
import { useWidth } from "./use-width";

const HEIGHT = 330;
const PHONE_HEIGHT = 250;
const TOP = 30;
const BOTTOM = 52;
/** Space between this month and the next one, where the rule goes. */
const SPLIT = 24;
const STACK: Cert[] = ["paid", "confirmed", "estimated"];

const monthName = (month: string, style: "short" | "long") =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-US", { month: style, timeZone: "UTC" });

/** A bar segment with only its top corners rounded, and only when it is on top. */
function segmentPath(x: number, y: number, w: number, h: number, radius: number): string {
  const r = Math.max(0, Math.min(radius, h, w / 2));
  return `M${x} ${y + h}V${y + r}a${r} ${r} 0 0 1 ${r} ${-r}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}V${y + h}Z`;
}

/**
 * Dividends by month, a year back and a year ahead: solid when paid, lighter
 * when declared, outlined when estimated. One line runs over all of it: the
 * average per month, and how it moves.
 *
 * On a narrow card it keeps six months each way, so bars stay wide enough to
 * tell apart. Point at a month for its amounts, or focus the chart and use the
 * arrow keys. The same figures are in a table for screen readers.
 */
export function MonthlyIncomeChart({
  months,
  currentMonth,
  currency,
  averages,
}: {
  months: IncomeMonth[];
  currentMonth: string;
  currency: string;
  /** The average per month as it stood in each of `months`, drawn as one line
   *  over the bars. Where there is room it carries its own figures: where it
   *  started, where it is, and where it ends. */
  averages?: (number | null)[];
}) {
  const { ref, width } = useWidth<HTMLDivElement>(1176);
  const [active, setActive] = React.useState<number | null>(null);

  const narrow = width !== null && width < 640;
  const split = months.findIndex((m) => m.month === currentMonth) + 1;
  const shown = narrow ? months.slice(Math.max(0, split - 6), split + 6) : months;
  const shownAverages = averages
    ? narrow
      ? averages.slice(Math.max(0, split - 6), split + 6)
      : averages
    : [];
  const shownSplit = shown.findIndex((m) => m.month === currentMonth) + 1;
  const height = narrow ? PHONE_HEIGHT : HEIGHT;

  const whole = (n: number) => formatMoneyWhole({ amount: n.toFixed(2), currency });
  const exact = (n: number) => formatMoney({ amount: n.toFixed(2), currency });

  const max = Math.max(0, ...shown.map((m) => m.total), ...shownAverages.map((a) => a ?? 0));
  const rounded = barTicks(max);
  // The tallest bar may stand a little over the last line. Rounding the scale
  // up past it would spend the plot on empty space.
  const ticks = rounded.at(-1)! > max * 1.1 && rounded.length > 2 ? rounded.slice(0, -1) : rounded;
  const top = Math.max(max, ticks.at(-1)!);
  const axis = axisMoney(ticks, currency);
  const gutter = Math.ceil(Math.max(...ticks.map((t) => axis.label(t).length)) * 7.8) + 12;
  const lastAverage = shownAverages.at(-1) ?? null;
  const right = !narrow && lastAverage !== null ? 86 : 4;
  const edge = (width ?? 0) - right;
  const plotWidth = Math.max(0, edge - gutter - SPLIT);
  const slot = plotWidth / shown.length;
  const barWidth = Math.min(36, Math.max(6, slot * 0.7));
  const plotHeight = height - TOP - BOTTOM;
  const y = (v: number) => TOP + plotHeight * (1 - v / top);
  const centre = (i: number) => gutter + slot * (i + 0.5) + (i >= shownSplit ? SPLIT : 0);
  const every = slot < 34 ? 2 : 1;
  const ruleX = gutter + slot * shownSplit + SPLIT / 2;

  const line = shownAverages.flatMap((a, i) => (a === null ? [] : [`${centre(i)} ${y(a)}`]));
  const linePath = line.length > 1 ? `M${line.join("L")}` : null;
  const marked = active ?? shownSplit - 1;
  const markedAverage = shownAverages[marked] ?? null;

  const startAt = shownAverages.findIndex((a) => a !== null);
  const startAverage = shownAverages[startAt] ?? null;
  // The axis has already said "DKK".
  const onLine = (n: number) => (axis.unit ? Math.round(n).toLocaleString("en-US") : whole(n));
  // Edged like the line, so a figure stays readable over a bar.
  const lineLabel = {
    textAnchor: "middle",
    fontWeight: 600,
    fill: "var(--foreground)",
    stroke: "var(--card)",
    strokeWidth: 4,
    strokeLinejoin: "round",
    paintOrder: "stroke",
  } as const;

  function move(event: React.KeyboardEvent) {
    if (event.key === "Escape") return setActive(null);
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (step === 0) return;
    event.preventDefault();
    setActive((i) => Math.min(shown.length - 1, Math.max(0, (i ?? shownSplit - 1) + step)));
  }

  const hovered = active === null ? null : shown[active];

  return (
    <div
      ref={ref}
      role="group"
      aria-label="Dividends by month. Use the left and right arrow keys to read a month."
      tabIndex={0}
      onKeyDown={move}
      onBlur={() => setActive(null)}
      onMouseLeave={() => setActive(null)}
      className="relative rounded-control focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      // Reserved before the first measurement, so nothing below it moves.
      style={{ height }}
    >
      {width !== null && (
        <svg width={width} height={height} aria-hidden className="block overflow-visible text-xs">
          {axis.unit && (
            <text x={gutter - 12} y={TOP - 14} textAnchor="end" fill="var(--muted-foreground)">
              {axis.unit}
            </text>
          )}
          {ticks.map((t) => (
            <g key={t}>
              <line
                x1={gutter}
                x2={edge}
                y1={y(t)}
                y2={y(t)}
                stroke={t === 0 ? "var(--link-rule)" : "var(--hairline-faint)"}
              />
              <text x={gutter - 12} y={y(t) + 5} textAnchor="end" fill="var(--muted-foreground)">
                {axis.label(t)}
              </text>
            </g>
          ))}
          {shown.map((m, i) => {
            const x = centre(i) - barWidth / 2;
            const drawn = STACK.filter((c) => m[c] > 0);
            let floor = 0;
            return (
              <g
                key={m.month}
                data-month={m.month}
                opacity={active === null || active === i ? 1 : 0.45}
              >
                {drawn.map((c, s) => {
                  const from = y(floor);
                  floor += m[c];
                  const gap = s > 0 ? 2 : 0;
                  const segment = Math.max(1, from - y(floor) - gap);
                  const outlined = c === "estimated";
                  const inset = outlined ? 0.75 : 0;
                  return (
                    <path
                      key={c}
                      data-certainty={c}
                      d={segmentPath(
                        x + inset,
                        from - gap - segment + inset,
                        barWidth - 2 * inset,
                        Math.max(0.5, segment - inset),
                        s === drawn.length - 1 ? 5 : 0,
                      )}
                      fill={CERTAINTY_FILL[c]}
                      stroke={outlined ? CERTAINTY_LINE : undefined}
                      strokeWidth={outlined ? 1.5 : undefined}
                    />
                  );
                })}
                {(shownSplit - 1 - i) % every === 0 && (
                  <text
                    x={centre(i)}
                    y={y(0) + 22}
                    textAnchor="middle"
                    fill="var(--muted-foreground)"
                  >
                    {monthName(m.month, "short")}
                  </text>
                )}
                {(i === 0 || m.month.endsWith("-01")) && (
                  <text
                    x={centre(i)}
                    y={y(0) + 42}
                    textAnchor="middle"
                    fontWeight={600}
                    fill="var(--foreground)"
                  >
                    {m.month.slice(0, 4)}
                  </text>
                )}
              </g>
            );
          })}
          <line x1={ruleX} x2={ruleX} y1={TOP - 14} y2={y(0)} stroke="var(--link-rule)" />
          <text x={ruleX - 8} y={TOP - 4} textAnchor="end" fill="var(--muted-foreground)">
            This month
          </text>
          {/* Edged in the card's colour, so it stays one line where it crosses bars. */}
          {linePath && (
            <g data-average fill="none" strokeLinejoin="round" strokeLinecap="round">
              <path d={linePath} stroke="var(--card)" strokeWidth={5} />
              <path d={linePath} stroke="var(--foreground)" strokeWidth={2.5} />
              {markedAverage !== null && (
                <circle
                  cx={centre(marked)}
                  cy={y(markedAverage)}
                  r={5}
                  fill="var(--foreground)"
                  stroke="var(--card)"
                  strokeWidth={2.5}
                />
              )}
            </g>
          )}
          {active === null && !narrow && startAverage !== null && startAt < shownSplit - 3 && (
            <text {...lineLabel} x={centre(startAt)} y={y(startAverage) - 10}>
              {onLine(startAverage)}
            </text>
          )}
          {active === null && markedAverage !== null && (
            <text
              {...lineLabel}
              textAnchor="end"
              x={ruleX - 8}
              y={y(Math.max(markedAverage, shown[marked]!.total)) - 10}
            >
              {onLine(markedAverage)}
              {!narrow && " now"}
            </text>
          )}
          {!narrow && lastAverage !== null && (
            <text x={edge + 12} y={y(lastAverage) + 5} fill="var(--muted-foreground)">
              <tspan fontWeight={600} fill="var(--foreground)">
                {onLine(lastAverage)}
              </tspan>
              <tspan x={edge + 12} dy={18}>
                12-month
              </tspan>
              <tspan x={edge + 12} dy={17}>
                average
              </tspan>
            </text>
          )}
          {/* The whole column answers, not only the bar in it. */}
          {shown.map((m, i) => (
            <rect
              key={m.month}
              data-hit={m.month}
              x={centre(i) - slot / 2}
              y={0}
              width={slot}
              height={height}
              fill="transparent"
              onMouseEnter={() => setActive(i)}
              onClick={() => setActive(i)}
            />
          ))}
        </svg>
      )}
      {hovered && width !== null && (
        <ChartTip
          x={centre(active!)}
          width={width}
          clear={barWidth / 2 + 10}
          title={`${monthName(hovered.month, "long")} ${hovered.month.slice(0, 4)}`}
        >
          {STACK.filter((c) => hovered[c] > 0).length > 1 && (
            <ChartTipRow label="Total" value={exact(hovered.total)} />
          )}
          {STACK.filter((c) => hovered[c] > 0).map((c) => (
            <ChartTipRow key={c} label={CERTAINTY_LABEL[c]} value={exact(hovered[c])} />
          ))}
          {hovered.total === 0 && <div>Nothing due</div>}
          {markedAverage !== null && (
            <ChartTipRow label="12-month average" value={exact(markedAverage)} />
          )}
        </ChartTip>
      )}
      <p className="sr-only" aria-live="polite">
        {hovered &&
          `${monthName(hovered.month, "long")} ${hovered.month.slice(0, 4)}: ${exact(hovered.total)}${markedAverage === null ? "" : `, 12-month average ${exact(markedAverage)}`}`}
      </p>
      {/* In a box: a table ignores the one-pixel width that hides it. */}
      <div className="sr-only">
        <table>
          <caption>Dividends by month</caption>
          <thead>
            <tr>
              <th scope="col">Month</th>
              {STACK.map((c) => (
                <th key={c} scope="col">
                  {CERTAINTY_LABEL[c]}
                </th>
              ))}
              {averages && <th scope="col">12-month average</th>}
            </tr>
          </thead>
          <tbody>
            {months.map((m, i) => (
              <tr key={m.month}>
                <th scope="row">{`${monthName(m.month, "short")} ${m.month.slice(0, 4)}`}</th>
                {STACK.map((c) => (
                  <td key={c}>{exact(m[c])}</td>
                ))}
                {averages && <td>{averages[i] == null ? "" : exact(averages[i])}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
