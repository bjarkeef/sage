import { Card, CardTitle } from "@sage/ui";
import { formatMoneyWhole } from "../../lib/format";
import { biggestMonth, type IncomeMonth } from "../../lib/home";
import { CertaintyLegend } from "../charts/certainty-bars";
import { MonthlyIncomeChart } from "../charts/monthly-income-chart";

const longMonth = (month: string) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

export function IncomeMonthsCard({
  months,
  averages,
  todayISO,
  currency,
  expected,
}: {
  months: IncomeMonth[];
  /** The average per month as it stood in each of `months`. */
  averages: (number | null)[];
  todayISO: string;
  currency: string;
  /** The monthly figure the page opens with. */
  expected: number | null;
}) {
  const current = todayISO.slice(0, 7);
  const biggest = biggestMonth(months, todayISO);
  // The same month a year earlier carries its total too, so the pair reads as
  // a comparison.
  const labelled = biggest
    ? months
        .filter((m) => m.month.slice(5) === biggest.month.slice(5) && m.total > 0)
        .map((m) => m.month)
    : [];
  const whole = (n: number) => formatMoneyWhole({ amount: n.toFixed(2), currency });
  const now = averages[months.findIndex((m) => m.month === current)] ?? null;
  // The page counts 12 months from today and the line counts calendar months.
  // Where that is all that separates them, the page's figure is the one shown.
  const end = averages.at(-1) ?? null;
  const ahead =
    end !== null && expected !== null && Math.abs(end - expected) <= expected * 0.03
      ? expected
      : end;
  return (
    <Card>
      <CardTitle
        as="h2"
        className="mb-1.5"
        meta={
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-muted-foreground">
            <CertaintyLegend />
            <span className="inline-flex items-center gap-2">
              <i aria-hidden className="h-[3px] w-4 rounded-full bg-foreground" />
              Average per month
            </span>
          </div>
        }
      >
        Your dividends, month by month
      </CardTitle>
      {now !== null && ahead !== null && (
        <p className="mb-5 text-pretty text-base text-muted-foreground">
          Your average is <span className="font-semibold text-foreground">{whole(now)}</span> a
          month now
          {whole(now) === whole(ahead) ? (
            ", and should stay there"
          ) : (
            <>
              , and should be <span className="font-semibold text-foreground">{whole(ahead)}</span>{" "}
              by {longMonth(months.at(-1)!.month)}
            </>
          )}
          .
        </p>
      )}
      <MonthlyIncomeChart
        months={months}
        currentMonth={current}
        currency={currency}
        labelled={labelled}
        averages={averages}
      />
    </Card>
  );
}
