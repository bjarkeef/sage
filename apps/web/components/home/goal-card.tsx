"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Card, CardTitle, Skeleton } from "@sage/ui";
import { getGoal } from "../../lib/api";
import { formatMoney, formatMoneyWhole } from "../../lib/format";
import { qk } from "../../lib/query/keys";
import type { GoalViewDTO, MoneyDTO } from "../../lib/types";
import { NextMoney } from "./next-money";

const goalLink = (
  <Link href="/goal" className="text-link">
    Goal
  </Link>
);

/** When today's plan gets there, in one sentence. */
export function goalOutlook(view: GoalViewDTO): string {
  const result = view.result!;
  if (result.progressPct >= 100) return "You have reached it.";
  const monthly = Number(
    result.scenarios.find((s) => s.id === "portfolio")?.params.monthlyContribution ?? 0,
  );
  const adding =
    monthly > 0
      ? `Keep adding ${formatMoneyWhole({ amount: String(monthly), currency: result.currency })} a month and you`
      : "Without adding more, you";
  if (result.achievedYear === null) {
    return monthly > 0
      ? `Adding ${formatMoneyWhole({ amount: String(monthly), currency: result.currency })} a month does not get you there yet.`
      : "Without adding more, you do not get there.";
  }
  return `${adding} should get there around ${result.achievedYear}.`;
}

/**
 * @param perDay the daily income the page opens with. The goal works its own
 *   figure out from yields and lands a cent away; when the two agree to within
 *   a percent the card repeats the page's, so one screen never shows two.
 */
export function GoalCard({ perDay }: { perDay?: MoneyDTO | null }) {
  const { data, isPending, isError } = useQuery({
    queryKey: qk.goal(),
    queryFn: getGoal,
    staleTime: 300_000,
  });

  if (isPending) {
    return (
      <Card role="status" aria-label="Loading your goal">
        <Skeleton className="h-7 w-3/4" />
        <Skeleton className="mt-8 h-3 w-full rounded-full" />
        <Skeleton className="mt-8 h-12 w-full" />
      </Card>
    );
  }

  if (isError) {
    return (
      <Card>
        <CardTitle as="h2" className="flex-nowrap" meta={goalLink}>
          Your goal
        </CardTitle>
        <p className="text-base text-muted-foreground">It could not be loaded just now.</p>
      </Card>
    );
  }

  if (!data.goal) {
    return (
      <Card>
        <CardTitle as="h2">What are you working towards?</CardTitle>
        <p className="text-base text-muted-foreground">
          Pick a monthly income or a portfolio size, and this card shows how close you are.
        </p>
        <p className="mt-4">
          <Link href="/goal" className="text-link">
            Set a goal
          </Link>
        </p>
        <NextMoney />
      </Card>
    );
  }

  if (!data.result) {
    return (
      <Card>
        <CardTitle as="h2" className="flex-nowrap" meta={goalLink}>
          Your goal
        </CardTitle>
        <p className="text-base text-muted-foreground">
          Sage needs a little more to go on before it can show progress.
        </p>
      </Card>
    );
  }

  const { goal, result } = data;
  const income = goal.type === "passive_income";
  const pct = Math.max(0, Math.min(100, result.progressPct));
  const money = (n: number) => ({ amount: n.toFixed(2), currency: result.currency });
  // `goalAtTargetYear`, not the amount typed in: progress is measured against
  // the goal after inflation, so the two figures under the bar divide to it.
  // Income goals are stored per year and read here per day.
  const target = Number(result.goalAtTargetYear);
  const measured = Number(result.currentMetric);
  const lead = perDay?.currency === result.currency ? Number(perDay.amount) * 365 : NaN;
  const now = income && Math.abs(lead - measured) <= measured * 0.01 ? lead : measured;
  const typed = Number(goal.amount);
  const inflated = Math.abs(target - typed) >= 1;
  const goalText = `${formatMoneyWhole(money(income ? typed / 12 : typed))}${income ? " a month" : ""}`;
  return (
    <Card>
      <CardTitle as="h2" className="flex-nowrap" meta={goalLink}>
        {pct >= 100
          ? "You have reached your goal"
          : `${Math.min(99, Math.round(pct))}% of the way to your goal`}
      </CardTitle>
      <div
        role="img"
        aria-label={`${pct.toFixed(1)} percent of your goal`}
        className="mb-3 mt-7 h-3 overflow-hidden rounded-full bg-track"
      >
        <div
          className={`h-full rounded-full ${income ? "bg-income-fill" : "bg-chart-line"}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <div className="flex justify-between gap-4 text-base font-semibold">
        <span>
          {income ? `${formatMoney(money(now / 365))} a day` : formatMoneyWhole(money(now))}
        </span>
        <span>
          {income ? `${formatMoney(money(target / 365))} a day` : formatMoneyWhole(money(target))}
        </span>
      </div>
      <div className="flex justify-between gap-4 text-xs text-muted-foreground">
        <span>Now</span>
        <span>Your goal</span>
      </div>
      <p className="mt-5 text-pretty text-base">
        {inflated
          ? `Your goal is ${goalText}, counted with inflation up to ${goal.targetYear}.`
          : `Your goal is ${goalText}.`}
        {pct < 100 && ` ${goalOutlook(data)}`}
      </p>
      <NextMoney />
    </Card>
  );
}
