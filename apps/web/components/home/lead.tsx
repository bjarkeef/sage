"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { cn } from "@sage/ui";
import { getCategoriesView, getGoal } from "../../lib/api";
import { formatMoney, formatMoneyWhole } from "../../lib/format";
import { nextMoney, type IncomeLead } from "../../lib/home";
import { qk } from "../../lib/query/keys";
import type { MoneyDTO } from "../../lib/types";

const compact = (m: MoneyDTO) => (Number(m.amount) < 10 ? formatMoney(m) : formatMoneyWhole(m));

function Comparison({ changePct }: { changePct: number }) {
  const rounded = Math.round(changePct);
  if (rounded === 0) return <>, about the same as the last 12</>;
  return (
    <>
      ,{" "}
      <span className={cn("font-semibold", rounded > 0 ? "text-gain" : "text-loss")}>
        {rounded > 0 ? "up" : "down"} {Math.abs(rounded)}%
      </span>{" "}
      on the last 12
    </>
  );
}

/** The user's own targets, applied to the next money in. It says where that
 *  money would close a gap they defined, and never names something to buy. */
function NextMoney() {
  const { data: categories } = useQuery({
    queryKey: qk.categoriesView(null),
    queryFn: () => getCategoriesView(),
    staleTime: 300_000,
  });
  const { data: goal } = useQuery({
    queryKey: qk.goal(),
    queryFn: getGoal,
    staleTime: 300_000,
  });
  const next = nextMoney(categories, goal);
  if (!next) return null;
  return (
    <aside className="w-full border-t border-link-rule pt-3.5 text-base md:w-75 md:flex-none">
      <p className="text-pretty">
        <span className="font-semibold">
          {next.amount
            ? `Your next ${formatMoneyWhole(next.amount)} fits in ${next.name}.`
            : `${next.name} is furthest below your target.`}
        </span>{" "}
        It is {Math.round(next.actualPct)}% of your portfolio, and your target is{" "}
        {Math.round(next.targetPct)}%.
      </p>
      <p className="mt-2 text-sm">
        <Link href="/categories" className="text-link">
          See your categories
        </Link>
      </p>
    </aside>
  );
}

/** The sentence Home opens with. */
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
  return (
    <section className="flex flex-wrap items-end justify-between gap-x-12 gap-y-6 pb-9 pt-1 md:pt-3">
      <div className="min-w-0 max-w-[860px] flex-[1_1_520px] max-md:basis-full">
        <h1 className="lead-sentence">
          {income
            ? `Your portfolio should pay you about ${compact(income.perMonth)} a month.`
            : value
              ? `Your portfolio is worth ${formatMoneyWhole(value)}.`
              : "Your portfolio is up and running."}
        </h1>
        <p className="mt-4 text-lead text-muted-foreground">
          {income ? (
            <>
              That is {compact(income.perDay)} a day, or {compact(income.year)} over the next 12
              months {income.taxed ? "after" : "before"} tax
              {income.changePct !== null && <Comparison changePct={income.changePct} />}.
              {partialCurrency &&
                ` This counts payments in ${partialCurrency} only. Choose a currency under your account to add up the rest.`}
            </>
          ) : (
            "Nothing you hold is expected to pay a dividend in the next 12 months."
          )}
        </p>
      </div>
      <NextMoney />
    </section>
  );
}
