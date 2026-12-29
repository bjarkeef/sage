"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Card, CardTitle, Skeleton } from "@sage/ui";
import { getGoal } from "../../lib/api";
import { formatMoneyWhole } from "../../lib/format";
import { qk } from "../../lib/query/keys";
import type { GoalViewDTO } from "../../lib/types";
import { NextMoney } from "./next-money";

const goalLink = (
  <Link href="/goal" className="text-link">
    Goal
  </Link>
);

/** The plan in one title: whether it gets there, and when. */
function goalTitle(result: NonNullable<GoalViewDTO["result"]>): string {
  if (result.progressPct >= 100) return "You have reached your goal";
  if (result.achievedYear === null) return "Your plan does not reach your goal yet";
  return `You should reach your goal around ${result.achievedYear}`;
}

/** When the goal is reached and what that takes. How far along it is stands at the
 *  top of the page for an income goal, so only a value goal draws a bar here. */
export function GoalCard() {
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
        <div className="mt-6">
          <NextMoney />
        </div>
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
  const whole = (n: number) =>
    formatMoneyWhole({ amount: n.toFixed(2), currency: result.currency });
  // Income goals are stored per year and read here per month.
  const per = income ? 12 : 1;
  const typed = Number(goal.amount) / per;
  // Progress is measured against the goal after inflation, not the amount typed.
  const target = Number(result.goalAtTargetYear) / per;
  const monthly = Number(
    result.scenarios.find((s) => s.id === "portfolio")?.params.monthlyContribution ?? 0,
  );
  return (
    <Card>
      <CardTitle as="h2" className="flex-nowrap" meta={goalLink}>
        {goalTitle(result)}
      </CardTitle>
      <div className="grid gap-x-12 gap-y-6 md:grid-cols-2">
        <div>
          {!income && (
            <>
              <div
                role="img"
                aria-label={`${pct.toFixed(1)} percent of your goal`}
                className="mb-2 mt-1 h-1.5 overflow-hidden rounded-full bg-track"
              >
                <div className="h-full rounded-full bg-chart-line" style={{ width: `${pct}%` }} />
              </div>
              <p className="mb-4 text-sm text-muted-foreground">
                {whole(Number(result.currentMetric))} of {whole(target)},{" "}
                {Math.min(pct >= 100 ? 100 : 99, Math.round(pct))}%
              </p>
            </>
          )}
          <p className="text-pretty text-base text-muted-foreground">
            Your goal is {whole(typed)}
            {income && " a month"}
            {Math.abs(target - typed) >= 1 &&
              ` in today's money, or ${whole(target)} by ${goal.targetYear} with inflation`}
            .
            {pct < 100 &&
              (monthly > 0
                ? ` This counts on you adding ${whole(monthly)} a month.`
                : " This counts on you adding nothing more.")}
          </p>
        </div>
        <NextMoney />
      </div>
    </Card>
  );
}
