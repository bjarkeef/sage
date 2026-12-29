"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { getCategoriesView, getGoal } from "../../lib/api";
import { formatMoneyWhole } from "../../lib/format";
import { nextMoney } from "../../lib/home";
import { qk } from "../../lib/query/keys";

/** The user's own targets, applied to the next money in. It says where that
 *  money would close a gap they defined, and never names something to buy. */
export function NextMoney() {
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
    <aside className="text-base">
      <p className="text-pretty text-muted-foreground">
        <span className="font-semibold text-foreground">
          {next.amount
            ? `Your next ${formatMoneyWhole(next.amount)} fits in ${next.name}.`
            : `${next.name} is furthest below your target.`}
        </span>{" "}
        It is {Math.round(next.actualPct)}% of your portfolio, and your target is{" "}
        {Math.round(next.targetPct)}%.{" "}
        <Link href="/categories" className="text-link">
          See your categories
        </Link>
      </p>
    </aside>
  );
}
