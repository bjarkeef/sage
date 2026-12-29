import { Card, CardTitle } from "@sage/ui";
import { formatMoneyWhole } from "../../lib/format";
import { biggestMonth, type IncomeMonth } from "../../lib/home";
import { CertaintyLegend } from "../charts/certainty-bars";
import { MonthlyIncomeChart } from "../charts/monthly-income-chart";

export function IncomeMonthsCard({
  months,
  todayISO,
  currency,
  average,
}: {
  months: IncomeMonth[];
  todayISO: string;
  currency: string;
  /** Expected income a month over the next 12, after tax. */
  average: number | null;
}) {
  const biggest = biggestMonth(months, todayISO);
  const name =
    biggest &&
    new Date(`${biggest.month}-01T00:00:00Z`).toLocaleDateString("en-US", {
      month: "long",
      timeZone: "UTC",
    });
  // The same month a year earlier carries its total too, so the pair reads as
  // a comparison.
  const labelled = biggest
    ? months
        .filter((m) => m.month.slice(5) === biggest.month.slice(5) && m.total > 0)
        .map((m) => m.month)
    : [];
  return (
    <Card>
      <CardTitle
        as="h2"
        meta={
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-muted-foreground">
            <CertaintyLegend />
            {average !== null && (
              <span className="inline-flex items-center gap-2">
                <i aria-hidden className="w-4 border-t-2 border-dotted border-foreground" />
                Average ahead {formatMoneyWhole({ amount: average.toFixed(2), currency })}
              </span>
            )}
          </div>
        }
      >
        {name ? `${name} is your biggest month` : "Your dividends, month by month"}
      </CardTitle>
      <MonthlyIncomeChart
        months={months}
        currentMonth={todayISO.slice(0, 7)}
        currency={currency}
        labelled={labelled}
        average={average ?? undefined}
      />
    </Card>
  );
}
