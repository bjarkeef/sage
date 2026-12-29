import {
  ColorType,
  LineStyle,
  TickMarkType,
  type AreaSeriesPartialOptions,
  type ChartOptions,
  type DeepPartial,
  type IChartApi,
  type ISeriesApi,
  type LineSeriesPartialOptions,
  type MouseEventParams,
  type Time,
} from "lightweight-charts";

/** Normalize a lightweight-charts Time (ISO string, epoch seconds, or
 *  BusinessDay) into a UTC Date for tick labeling. */
function tickDate(time: Time): Date {
  if (typeof time === "string") return new Date(`${time}T00:00:00Z`);
  if (typeof time === "number") return new Date(time * 1000);
  return new Date(Date.UTC(time.year, time.month - 1, time.day));
}

export interface ChartTheme {
  line: string;
  text: string;
  card: string;
  /** The page ground behind the chart. The entrance curtain paints with it,
   *  so it has to be the real background rather than the card wash. */
  background: string;
  comparison1: string;
  comparison2: string;
  hairline: string;
  primary: string;
  gain: string;
  loss: string;
  costLine: string;
  marker: string;
  markerHalo: string;
  /** Ex-dividend dots: the paid step of the certainty ramp. */
  dividend: string;
}

/** Read chart colors from the active theme's CSS custom properties. Client-only. */
export function readChartTheme(): ChartTheme {
  const resolve = (name: string) =>
    getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return {
    line: resolve("--chart-line"),
    text: resolve("--muted-foreground"),
    card: resolve("--card"),
    background: resolve("--background"),
    comparison1: resolve("--chart-comparison-1"),
    comparison2: resolve("--chart-comparison-2"),
    hairline: resolve("--hairline"),
    primary: resolve("--primary"),
    gain: resolve("--gain"),
    loss: resolve("--loss"),
    costLine: resolve("--muted-foreground"),
    marker: resolve("--chart-marker"),
    markerHalo: resolve("--chart-marker-halo"),
    dividend: resolve("--certainty-paid"),
  };
}

/** Apply an alpha to a resolved CSS colour. Theme tokens resolve to hex or to
 *  rgb()/rgba(), so both are handled. When the input color already has an alpha
 *  channel, the result's alpha is (input alpha) × (requested alpha). For 6-digit
 *  hex (#rrggbb) with no existing alpha, returns hex format as before; for all
 *  colors with alpha or other formats, returns rgba(). */
export function withChartAlpha(color: string, alpha: number): string {
  // Handle hex colors: #rgb, #rgba, #rrggbb, #rrggbbaa
  if (color.startsWith("#")) {
    const hex = color.slice(1);
    let r: number, g: number, b: number;
    let inputAlpha = 1;
    let hasAlpha = false;

    if (hex.length === 3) {
      // #rgb
      r = parseInt(hex.slice(0, 1) + hex.slice(0, 1), 16);
      g = parseInt(hex.slice(1, 2) + hex.slice(1, 2), 16);
      b = parseInt(hex.slice(2, 3) + hex.slice(2, 3), 16);
      hasAlpha = true; // Will convert to rgba
    } else if (hex.length === 4) {
      // #rgba
      r = parseInt(hex.slice(0, 1) + hex.slice(0, 1), 16);
      g = parseInt(hex.slice(1, 2) + hex.slice(1, 2), 16);
      b = parseInt(hex.slice(2, 3) + hex.slice(2, 3), 16);
      inputAlpha = parseInt(hex.slice(3, 4) + hex.slice(3, 4), 16) / 255;
      hasAlpha = true;
    } else if (hex.length === 6) {
      // #rrggbb — keep old behavior for backward compatibility
      return `${color}${Math.round(alpha * 255)
        .toString(16)
        .padStart(2, "0")}`;
    } else if (hex.length === 8) {
      // #rrggbbaa
      r = parseInt(hex.slice(0, 2), 16);
      g = parseInt(hex.slice(2, 4), 16);
      b = parseInt(hex.slice(4, 6), 16);
      inputAlpha = parseInt(hex.slice(6, 8), 16) / 255;
      hasAlpha = true;
    } else {
      // Unparseable hex format
      return color;
    }

    if (hasAlpha) {
      const resultAlpha = inputAlpha * alpha;
      return `rgba(${r}, ${g}, ${b}, ${resultAlpha})`;
    }

    // Should not reach here, but just in case
    return color;
  }

  // Handle rgb() / rgba() formats
  if (color.startsWith("rgb")) {
    const nums = color.match(/[\d.]+/g);
    if (!nums || nums.length < 3) return color;

    const r = nums[0];
    const g = nums[1];
    const b = nums[2];
    const inputAlpha = nums.length > 3 ? parseFloat(nums[3] || "1") : 1;
    const resultAlpha = inputAlpha * alpha;

    return `rgba(${r}, ${g}, ${b}, ${resultAlpha})`;
  }

  // Unparseable color
  return color;
}

export function baseChartOptions(
  theme: ChartTheme,
  width: number,
  height: number,
  // Abbreviation is an axis-level property: a chart whose shortest selectable
  // range is a month or longer (performance, most of the portfolio/asset
  // charts) must never surface a day-level tick, even though
  // lightweight-charts still hands the formatter a DayOfMonth-typed tick at
  // those spans. Only a range genuinely shorter than a month (the "1W" chip)
  // should opt in to day granularity.
  allowDayTicks = false,
): DeepPartial<ChartOptions> {
  return {
    width,
    height,
    layout: {
      background: { type: ColorType.Solid, color: "transparent" },
      textColor: theme.text,
      attributionLogo: false,
    },
    grid: {
      vertLines: { visible: false },
      horzLines: { visible: true, color: theme.hairline },
    },
    crosshair: {
      // `--hairline` is alpha .07 — a card border, invisible as a crosshair.
      // The line was configured and drawn all along and still read as "there is
      // no crosshair", which is the same thing as not having one.
      vertLine: {
        color: withChartAlpha(theme.text, 0.45),
        width: 1,
        style: LineStyle.Dashed,
        labelVisible: false,
      },
      horzLine: { visible: false, labelVisible: false },
    },
    timeScale: {
      borderVisible: false,
      fixLeftEdge: true,
      fixRightEdge: true,
      // One label grammar per axis: the year appears once, at the boundary
      // where it changes, and every other tick reads as a month name. Narrow
      // widths (and month-or-longer ranges generally) make lightweight-charts
      // hand out DayOfMonth-typed ticks alongside Month ones — without
      // `allowDayTicks`, those still render as a month name rather than a
      // bare day-of-month digit or a "MMM d" label mixed in with "MMM" ones.
      tickMarkFormatter: (time: Time, tickMarkType: TickMarkType) => {
        const d = tickDate(time);
        if (tickMarkType === TickMarkType.Year) return String(d.getUTCFullYear());
        if (tickMarkType === TickMarkType.Month || !allowDayTicks)
          return d.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" });
        return d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
      },
    },
    rightPriceScale: { visible: false, scaleMargins: { top: 0.12, bottom: 0.12 } },
    handleScroll: { vertTouchDrag: false },
  };
}

/** The area series. With no `color` it is the sage accent, as the overview and
 *  /performance draw it; the asset chart passes `lineColorFor(direction)`.
 *  No pinned last-price label or price line: the number lives in the header. */
export function areaSeriesOptions(
  theme: ChartTheme,
  color: string = theme.line,
): AreaSeriesPartialOptions {
  return {
    lineColor: color,
    topColor: withChartAlpha(color, 0.18),
    bottomColor: withChartAlpha(color, 0),
    lineWidth: 2,
    lastValueVisible: false,
    priceLineVisible: false,
    crosshairMarkerRadius: 4,
    crosshairMarkerBorderColor: theme.card,
    crosshairMarkerBackgroundColor: color,
  };
}

/** The asset chart's line colour: how the selected range ended (DESIGN.md
 *  accent allowlist, "one deliberate departure"). */
export function lineColorFor(direction: "up" | "down" | "flat", theme: ChartTheme): string {
  if (direction === "up") return theme.gain;
  if (direction === "down") return theme.loss;
  return theme.text;
}

/** A comparison index on the asset chart: thin and neutral — colour belongs to
 *  the holding. */
export function benchmarkSeriesOptions(theme: ChartTheme): LineSeriesPartialOptions {
  return {
    color: theme.text,
    lineWidth: 1,
    lineStyle: LineStyle.Solid,
    crosshairMarkerVisible: false,
    lastValueVisible: false,
    priceLineVisible: false,
  };
}

export function comparisonSeriesOptions(theme: ChartTheme, index: 0 | 1): LineSeriesPartialOptions {
  return {
    color: index === 0 ? theme.comparison1 : theme.comparison2,
    lineWidth: 1,
    lineStyle: LineStyle.Dashed,
    crosshairMarkerVisible: false,
    lastValueVisible: false,
  };
}

/** Content for a trade-marker tooltip: a colored headline (Buy/Sell) over a
 *  muted detail line (price · date). */
export interface MarkerTip {
  primary: string;
  secondary: string;
  /** Token text-color class for the headline, e.g. "text-primary" / "text-loss". */
  colorClass: string;
}

/** Floating tooltip following the crosshair. Shows the hovered trade marker's
 *  details when `resolveMarker` returns one for the hovered object; otherwise
 *  the series value + date. Returns a cleanup function. Container must be
 *  position:relative. */
export function attachHoverTooltip(
  chart: IChartApi,
  series: ISeriesApi<"Area">,
  container: HTMLElement,
  formatValue: (value: number) => string,
  resolveMarker?: (id: unknown) => MarkerTip | null,
  opts: {
    /** false: marker labels only — the asset page reads the hovered price in
     *  its header instead of a floating tooltip. */
    showValue?: boolean;
  } = {},
): () => void {
  const showValue = opts.showValue ?? true;
  const tip = document.createElement("div");
  tip.className =
    "pointer-events-none absolute z-10 hidden rounded-control border border-hairline bg-popover px-2.5 py-1.5 text-popover-foreground tabular-nums text-xs shadow-md";
  container.appendChild(tip);

  const place = (x0: number, y0: number) => {
    tip.classList.remove("hidden");
    const x = Math.min(Math.max(x0 + 12, 0), container.clientWidth - tip.offsetWidth - 8);
    const y = Math.max(y0 - tip.offsetHeight - 12, 0);
    tip.style.left = `${x}px`;
    tip.style.top = `${y}px`;
  };

  const onMove = (param: MouseEventParams) => {
    // A hovered trade marker takes precedence over the price/date readout.
    const marker = resolveMarker?.(param.hoveredObjectId);
    if (marker && param.point) {
      tip.replaceChildren();
      const head = document.createElement("div");
      head.className = `${marker.colorClass} font-medium`;
      head.textContent = marker.primary;
      const detail = document.createElement("div");
      detail.className = "text-muted-foreground";
      detail.textContent = marker.secondary;
      tip.append(head, detail);
      place(param.point.x, param.point.y);
      return;
    }

    const data = param.seriesData.get(series) as { value?: number } | undefined;
    if (!showValue || !param.point || !param.time || data?.value == null) {
      tip.classList.add("hidden");
      return;
    }
    tip.replaceChildren();
    const val = document.createElement("div");
    val.textContent = formatValue(data.value);
    const date = document.createElement("div");
    date.className = "text-muted-foreground";
    // Time is string | UTCTimestamp | BusinessDay; our series use "YYYY-MM-DD" strings.
    const t = param.time;
    const dateKey =
      typeof t === "string"
        ? t
        : typeof t === "number"
          ? new Date(t * 1000).toISOString().slice(0, 10)
          : `${t.year}-${String(t.month).padStart(2, "0")}-${String(t.day).padStart(2, "0")}`;
    date.textContent = new Date(`${dateKey}T00:00:00`).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
    tip.append(val, date);
    place(param.point.x, param.point.y);
  };

  chart.subscribeCrosshairMove(onMove);
  return () => {
    chart.unsubscribeCrosshairMove(onMove);
    tip.remove();
  };
}
