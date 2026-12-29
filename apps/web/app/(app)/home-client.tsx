"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { EmptyState, ErrorState, PageShell, buttonVariants } from "@sage/ui";
import { getDashboard } from "../../lib/api";
import { incomeLead, incomeMonths, monthlyAverages, nextArrivals } from "../../lib/home";
import { qk } from "../../lib/query/keys";
import type { DashboardDTO } from "../../lib/types";
import { FxStaleCallout } from "../../components/fx-stale-callout";
import { FxUnavailableCallout } from "../../components/fx-unavailable-callout";
import { ArrivalsCard } from "../../components/home/arrivals-card";
import { GoalCard } from "../../components/home/goal-card";
import { IncomeMonthsCard } from "../../components/home/income-months-card";
import { HomeLead } from "../../components/home/lead";
import { ValueCard } from "../../components/home/value-card";
import { HomePageSkeleton } from "../../components/skeletons";
import { TransactionDialog } from "../../components/transaction-dialog";

/** The first screen after sign-up, and the only thing on it: what this page
 *  will say, and the two ways to get there. Import leads, because anyone
 *  arriving with a portfolio already has it in a broker CSV. */
function Welcome() {
  return (
    <PageShell>
      <section className="mx-auto max-w-2xl py-20 text-center sm:py-28">
        <h1 className="lead-sentence">See what your portfolio pays you.</h1>
        <p className="mx-auto mt-5 max-w-lg text-pretty text-lead text-muted-foreground">
          Bring in your transactions and Sage works out your dividends: what has been paid, what is
          on its way, and what the next 12 months should look like.
        </p>
        <div className="mt-10 flex flex-col items-center gap-3">
          <Link href="/import" className={buttonVariants({ size: "lg" })}>
            Import from a broker CSV
          </Link>
          <TransactionDialog
            mode="add"
            triggerLabel="Add a single transaction"
            triggerVariant="ghost"
          />
        </div>
      </section>
    </PageShell>
  );
}

/** Nothing has ever been entered. A portfolio that was sold in full is not
 *  this: it has history to show. */
function neverUsed(d: DashboardDTO): boolean {
  return (
    d.positions.length === 0 &&
    d.incomeStream.length === 0 &&
    d.subtotalsByCurrency.length === 0 &&
    d.history.points.length === 0
  );
}

export function HomeClient() {
  const {
    data: dashboard,
    isError,
    refetch,
  } = useQuery({
    queryKey: qk.dashboard(),
    queryFn: () => getDashboard(),
    // The API answers with the prices it has and fetches newer ones behind the
    // response. After a break, ask again a few times so the chart catches up
    // while the page is open.
    refetchInterval: (query) =>
      query.state.data?.history.stalePrices.length && query.state.dataUpdateCount < 5
        ? 10_000
        : false,
  });

  if (!dashboard) {
    return (
      <PageShell animate={false}>
        {isError ? (
          <ErrorState
            message="Your portfolio could not be loaded. Check that the Sage API is running."
            onRetry={() => void refetch()}
          />
        ) : (
          <HomePageSkeleton />
        )}
      </PageShell>
    );
  }
  if (neverUsed(dashboard)) return <Welcome />;

  const todayISO = new Date().toISOString().slice(0, 10);
  const { incomeStream: stream, positions, subtotalsByCurrency: subtotals } = dashboard;
  const taxRate = dashboard.income.dividendTaxRate;
  // The API keeps only points in the headline's currency.
  const incomeCurrency = stream[0]?.currency ?? null;
  const months = incomeMonths(stream, todayISO, taxRate);
  const hasMonths = incomeCurrency !== null && months.some((m) => m.total > 0);
  const arrivals = nextArrivals(stream, todayISO, taxRate);
  const names = new Map(positions.map((p) => [p.symbol, p.name]));

  const lead = incomeLead(dashboard, todayISO);
  const averages = monthlyAverages(stream, months, taxRate);
  const averageNow =
    lead?.perMonth.currency === incomeCurrency
      ? (averages[months.findIndex((m) => m.month === todayISO.slice(0, 7))] ?? null)
      : null;

  const header =
    positions.length === 0 ? (
      <section className="pb-9 pt-1 md:pt-3">
        <h1 className="lead-sentence">You do not hold anything right now.</h1>
        <p className="mt-4 text-lead text-muted-foreground">Your history is still here.</p>
      </section>
    ) : (
      <HomeLead
        income={lead}
        averageNow={averageNow}
        value={subtotals.length === 1 ? subtotals[0]!.marketValue : null}
        partialCurrency={subtotals.length > 1 ? incomeCurrency : null}
      />
    );

  return (
    <PageShell>
      {header}
      <div className="grid gap-6 lg:grid-cols-12">
        {(dashboard.fxIncomplete || dashboard.fxStale) && (
          <div className="space-y-3 lg:col-span-12">
            {dashboard.fxIncomplete && (
              <FxUnavailableCallout>
                Exchange rates are missing for some of your holdings, so they are left out of these
                totals.
              </FxUnavailableCallout>
            )}
            {dashboard.fxStale && <FxStaleCallout asOf={dashboard.fxRatesAsOf} />}
          </div>
        )}
        {hasMonths && (
          <div className="min-w-0 lg:col-span-12">
            <IncomeMonthsCard
              months={months}
              todayISO={todayISO}
              currency={incomeCurrency}
              averages={averages}
            />
          </div>
        )}
        {arrivals && incomeCurrency && (
          <div className="grid min-w-0 lg:col-span-5">
            <ArrivalsCard arrivals={arrivals} currency={incomeCurrency} names={names} />
          </div>
        )}
        {(positions.length > 0 || dashboard.history.points.length > 1) && (
          <div
            className={`grid min-w-0 ${arrivals && incomeCurrency ? "lg:col-span-7" : "lg:col-span-12"}`}
          >
            <ValueCard dashboard={dashboard} worthInLead={lead === null && positions.length > 0} />
          </div>
        )}
        <div className="grid min-w-0 lg:col-span-12">
          <GoalCard />
        </div>
        {positions.length === 0 && (
          <div className="lg:col-span-12">
            <EmptyState
              message="Add a transaction, or bring in your portfolio from a broker CSV."
              action={<TransactionDialog mode="add" />}
            />
          </div>
        )}
      </div>
    </PageShell>
  );
}
