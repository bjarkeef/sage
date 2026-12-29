"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { cn } from "@sage/ui";
import { getGoal } from "../../lib/api";
import { formatMoney, formatMoneyWhole } from "../../lib/format";
import type { IncomeLead } from "../../lib/home";
import { qk } from "../../lib/query/keys";
import type { MoneyDTO } from "../../lib/types";

const compact = (m: MoneyDTO) => (Number(m.amount) < 10 ? formatMoney(m) : formatMoneyWhole(m));

/** "DKK 2,249" with the code set small: at this size three capitals would
 *  outweigh the figure, and on a phone two of them do not fit side by side. */
function Amount({ children }: { children: string }) {
  const [, code, figure] = /^([^\d\s]{2,})\s?(.+)$/.exec(children) ?? [];
  if (!code) return children;
  return (
    <>
      <span className="font-sans text-base font-medium tracking-normal text-muted-foreground">
        {code}
      </span>{" "}
      {figure}
    </>
  );
}

/** A name, a figure and a note. The three rows are shared with the figures
 *  beside it, so names, baselines and notes line up whatever their size. */
function Figure({
  name,
  value,
  first = false,
  className,
  children,
}: {
  name: string;
  value: string;
  /** The one the eye should land on. */
  first?: boolean;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "row-span-3 grid min-w-0 grid-rows-subgrid",
        first && "max-md:col-span-2 max-md:mb-5",
        className,
      )}
    >
      <dt className="text-base text-muted-foreground">{name}</dt>
      <dd className={cn("self-baseline-last", first ? "lead-num pt-2" : "hero-num")}>
        <Amount>{value}</Amount>
      </dd>
      <dd className="text-sm text-muted-foreground">{children}</dd>
    </div>
  );
}

function Change({ changePct }: { changePct: number | null }) {
  if (changePct === null) return null;
  const rounded = Math.round(changePct);
  if (rounded === 0) return <>About the same as the past 12 months</>;
  return (
    <>
      <span className={cn("font-semibold", rounded > 0 ? "text-gain" : "text-loss")}>
        {Math.abs(rounded)}% {rounded > 0 ? "more" : "less"}
      </span>{" "}
      than the past 12 months
    </>
  );
}

/** Where the monthly average stands today, set against the one expected. */
function averageNote(expected: MoneyDTO, now: number | null): string | null {
  if (now === null) return null;
  const current = compact({ amount: now.toFixed(2), currency: expected.currency });
  if (current === compact(expected)) return "The same as now";
  return `${now < Number(expected.amount) ? "Up" : "Down"} from ${current} now`;
}

/** What Home opens with: what the portfolio should pay a month, a year and a
 *  day, each as a figure of its own so none has to be read out of a sentence. */
export function HomeLead({
  income,
  averageNow,
  value,
  partialCurrency,
}: {
  income: IncomeLead | null;
  /** The average per month over the 12 months ending with this one. */
  averageNow: number | null;
  /** Worth, for a book that is not expected to pay anything. */
  value: MoneyDTO | null;
  /** Set when only payments in this currency could be added up. */
  partialCurrency: string | null;
}) {
  const { data: view } = useQuery({
    queryKey: qk.goal(),
    queryFn: getGoal,
    staleTime: 300_000,
    enabled: income !== null,
  });

  if (!income) {
    return (
      <section className="pb-9 pt-1 md:pt-3">
        <h1 className="lead-sentence">
          {value
            ? `Your portfolio is worth ${formatMoneyWhole(value)}.`
            : "Your portfolio is up and running."}
        </h1>
        <p className="mt-4 text-lead text-muted-foreground">
          Nothing you hold is expected to pay a dividend in the next 12 months.
        </p>
      </section>
    );
  }

  const goal =
    view?.goal?.type === "passive_income" && view.result?.currency === income.perDay.currency
      ? {
          perDay: formatMoney({
            amount: (Number(view.result.goalAtTargetYear) / 365).toFixed(2),
            currency: income.perDay.currency,
          }),
          pct: Math.max(0, view.result.progressPct),
        }
      : null;
  return (
    <section className="pb-10 pt-1 md:pt-3">
      <h1 className="text-lead font-semibold">
        Your next 12 months of dividends{" "}
        <span className="whitespace-nowrap font-normal text-muted-foreground">
          {income.taxed ? "after" : "before"} tax
        </span>
      </h1>
      <dl className="mt-7 grid grid-cols-2 gap-x-6 gap-y-2.5 md:grid-cols-12">
        <Figure
          className="md:col-span-5"
          first
          name="Average a month"
          value={compact(income.perMonth)}
        >
          {averageNote(income.perMonth, averageNow)}
        </Figure>
        <Figure className="md:col-span-4" name="In total" value={compact(income.year)}>
          <Change changePct={income.changePct} />
        </Figure>
        <Figure className="md:col-span-3" name="A day" value={compact(income.perDay)}>
          {goal &&
            (goal.pct >= 100 ? (
              `You have reached your ${goal.perDay} goal`
            ) : (
              <>
                <span
                  aria-hidden
                  className="mb-2 mt-1 block h-1.5 overflow-hidden rounded-full bg-track"
                >
                  <span
                    className="block h-full rounded-full bg-income-fill"
                    style={{ width: `${goal.pct}%` }}
                  />
                </span>
                {Math.min(99, Math.round(goal.pct))}% of your {goal.perDay} goal
              </>
            ))}
        </Figure>
      </dl>
      {partialCurrency && (
        <p className="mt-5 text-sm text-muted-foreground">
          This counts payments in {partialCurrency} only. Choose a currency under Settings and
          account, at the top right, to add up the rest.
        </p>
      )}
    </section>
  );
}
