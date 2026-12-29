"use client";

import * as React from "react";
import Link from "next/link";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Card, CardTitle, SegmentedControl, cn } from "@sage/ui";
import { getPortfolioHistory } from "../../lib/api";
import { formatMoney, formatMoneyWhole } from "../../lib/format";
import { qk } from "../../lib/query/keys";
import type { DashboardDTO } from "../../lib/types";
import { ValueChart } from "../charts/value-chart";
import { FxApproximatedCallout } from "../fx-approximated-callout";
import { StalePricesCallout } from "../stale-prices-callout";

const RANGES = [
  { label: "3 months", value: "3M" },
  { label: "1 year", value: "1Y" },
  { label: "All", value: "ALL" },
];
/** The range the dashboard already carries. */
const LOADED_RANGE = "1Y";

function Change({ value, children }: { value: number; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        "font-semibold",
        value > 0 ? "text-gain" : value < 0 ? "text-loss" : "text-foreground",
      )}
    >
      {children}
    </span>
  );
}

const sign = (n: number) => (n > 0 ? "+" : n < 0 ? "−" : "");

export function ValueCard({
  dashboard,
  worthInLead = false,
}: {
  dashboard: DashboardDTO;
  /** The page already opens with what the portfolio is worth. */
  worthInLead?: boolean;
}) {
  const [range, setRange] = React.useState(LOADED_RANGE);
  const currency = dashboard.displayCurrency ?? undefined;
  const { data: fetched, isError } = useQuery({
    queryKey: qk.portfolioHistory(range, currency),
    queryFn: () => getPortfolioHistory(range, currency),
    staleTime: 300_000,
    // The previous range stays up while the next one loads.
    placeholderData: keepPreviousData,
    enabled: range !== LOADED_RANGE,
  });
  // The year comes with the dashboard, so it is never asked for twice and never
  // disagrees with the figure in the title.
  const history = range === LOADED_RANGE ? dashboard.history : (fetched ?? dashboard.history);

  const { subtotalsByCurrency: subtotals, todayChange, ytdTwr } = dashboard;
  const single = subtotals.length === 1 ? subtotals[0]! : null;
  const points = history.points.map((p) => ({
    date: p.date,
    value: Number(p.value.amount),
    invested: Number(p.invested.amount),
  }));
  const last = points.at(-1);
  const chartCurrency = history.points.at(-1)?.value.currency;
  const charted = points.length > 1 && chartCurrency !== undefined;
  const gain = last ? last.value - last.invested : 0;
  const today = todayChange ? Number(todayChange.amount.amount) : null;

  return (
    <Card className="flex flex-col">
      <CardTitle
        as="h2"
        className="mb-1.5 flex-nowrap"
        meta={
          <Link href="/performance" className="text-link">
            Performance
          </Link>
        }
      >
        {single && worthInLead
          ? "Your portfolio over time"
          : single
            ? `Your portfolio is worth ${formatMoneyWhole(single.marketValue)}`
            : `Your portfolio is in ${subtotals.length} currencies`}
      </CardTitle>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        {single ? (
          <p className="text-sm text-muted-foreground">
            {today !== null && (
              <>
                <Change value={today}>
                  {sign(today)}
                  {formatMoneyWhole({
                    amount: String(Math.abs(today)),
                    currency: todayChange!.amount.currency,
                  })}
                </Change>{" "}
                today
              </>
            )}
            {today !== null && ytdTwr !== null && ", "}
            {ytdTwr !== null && (
              <>
                <Change value={ytdTwr}>
                  {sign(ytdTwr)}
                  {Math.abs(ytdTwr * 100).toFixed(1)}%
                </Change>{" "}
                this year
                {dashboard.ytdTwrIncomplete && ", though some prices from this year are missing"}
              </>
            )}
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">
            {subtotals.map((s) => formatMoney(s.marketValue)).join(", ")}. Choose a currency under
            your account to see one total.
          </p>
        )}
        {charted && (
          <SegmentedControl size="sm" options={RANGES} value={range} onChange={setRange} />
        )}
      </div>
      {charted ? (
        <>
          <div className="mt-4">
            <ValueChart key={range} points={points} currency={chartCurrency} />
          </div>
          {isError && range !== LOADED_RANGE ? (
            <p role="alert" className="mt-4 text-sm text-muted-foreground">
              That range could not be loaded, so this is still the past year.
            </p>
          ) : (
            <p className="mt-auto pt-4 text-base text-muted-foreground">
              The gap today is your {gain < 0 ? "loss" : "gain"}:{" "}
              <span className="font-semibold text-foreground">
                {formatMoneyWhole({ amount: Math.abs(gain).toFixed(2), currency: chartCurrency })}
              </span>
              {last!.invested > 0 &&
                `, or ${((Math.abs(gain) / last!.invested) * 100).toFixed(1)}% on what you invested`}
              .
            </p>
          )}
          {history.fxApproximated && <FxApproximatedCallout className="mt-3 bg-transparent p-0" />}
          <StalePricesCallout stale={history.stalePrices} className="mt-3 bg-transparent p-0" />
        </>
      ) : (
        <p className="mt-6 text-sm text-muted-foreground">
          The chart starts once Sage has two days of prices.
        </p>
      )}
    </Card>
  );
}
