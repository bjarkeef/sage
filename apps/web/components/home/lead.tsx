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

function Figure({
  name,
  value,
  note,
  first = false,
}: {
  name: string;
  value: string;
  note?: React.ReactNode;
  /** The one the eye should land on. */
  first?: boolean;
}) {
  return (
    <div className={cn("min-w-0", first && "max-md:col-span-2")}>
      <dt className="text-base text-muted-foreground">{name}</dt>
      <dd className={cn("mt-2.5", first ? "lead-num" : "hero-num")}>{value}</dd>
      {note && <dd className="mt-1.5 text-sm text-muted-foreground">{note}</dd>}
    </div>
  );
}

function yearNote(changePct: number | null) {
  if (changePct === null) return null;
  const rounded = Math.round(changePct);
  if (rounded === 0) return "About the same as the last 12";
  return (
    <>
      <span className={cn("font-semibold", rounded > 0 ? "text-gain" : "text-loss")}>
        {rounded > 0 ? "Up" : "Down"} {Math.abs(rounded)}%
      </span>{" "}
      on the last 12
    </>
  );
}

/** What Home opens with: what the portfolio should pay a month, a year and a
 *  day, each as a figure of its own so none has to be read out of a sentence. */
export function HomeLead({
  income,
  value,
  partialCurrency,
}: {
  income: IncomeLead | null;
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

  const target =
    view?.goal?.type === "passive_income" && view.result?.currency === income.perDay.currency
      ? Number(view.result.goalAtTargetYear) / 365
      : 0;
  return (
    <section className="pb-9 pt-1 md:pt-3">
      <h1 className="text-lead font-semibold">
        Your dividends{" "}
        <span className="font-normal text-muted-foreground">
          {income.taxed ? "after" : "before"} tax
        </span>
      </h1>
      <dl className="mt-6 grid grid-cols-2 items-end gap-x-6 gap-y-7 md:grid-cols-[1.25fr_1fr_1fr] md:gap-x-10">
        <Figure
          first
          name="Average a month"
          value={compact(income.perMonth)}
          note="Over the next 12 months"
        />
        <Figure
          name="Next 12 months"
          value={compact(income.year)}
          note={yearNote(income.changePct)}
        />
        <Figure
          name="A day"
          value={compact(income.perDay)}
          note={
            target > 0
              ? `Your goal is ${formatMoney({ amount: target.toFixed(2), currency: income.perDay.currency })}`
              : null
          }
        />
      </dl>
      {partialCurrency && (
        <p className="mt-5 text-sm text-muted-foreground">
          This counts payments in {partialCurrency} only. Choose a currency under your account to
          add up the rest.
        </p>
      )}
    </section>
  );
}
