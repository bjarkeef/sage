import { Card, CardTitle } from "@sage/ui";
import type { IncomeMonth } from "../../lib/home";
import { CertaintyLegend } from "../charts/certainty-bars";
import { MonthlyIncomeChart } from "../charts/monthly-income-chart";

export function IncomeMonthsCard({
  months,
  averages,
  todayISO,
  currency,
}: {
  months: IncomeMonth[];
  /** The average per month as it stood in each of `months`. */
  averages: (number | null)[];
  todayISO: string;
  currency: string;
}) {
  return (
    <Card>
      <CardTitle as="h2" meta={<CertaintyLegend className="max-md:hidden" />}>
        Month by month
      </CardTitle>
      <MonthlyIncomeChart
        months={months}
        currentMonth={todayISO.slice(0, 7)}
        currency={currency}
        averages={averages}
      />
      {/* Under the plot on a phone, where it would push the bars off the screen. */}
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 md:hidden">
        <CertaintyLegend />
        <span className="inline-flex items-center gap-2 text-xs text-muted-foreground">
          <i aria-hidden className="h-[3px] w-4 rounded-full bg-foreground" />
          12-month average
        </span>
      </div>
    </Card>
  );
}
