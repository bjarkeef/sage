import Link from "next/link";
import { Card, CardTitle } from "@sage/ui";
import { formatDate, formatMoney, formatMoneyWhole } from "../../lib/format";
import type { Arrivals } from "../../lib/home";
import { CertaintySwatch } from "../charts/certainty-bars";

const MAX_ROWS = 6;

function monthName(month: string): string {
  return new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-US", {
    month: "long",
    timeZone: "UTC",
  });
}

function headline(arrivals: Arrivals, money: string): string {
  const month = monthName(arrivals.month);
  if (arrivals.span === "within") return `${money} more arrives in ${month}`;
  if (arrivals.span === "by") return `${money} arrives by the end of ${month}`;
  return `${money} arrives in ${month}`;
}

/** The next payments, one row each. Only an estimate says so: a declared payment
 *  is what the card promises, and saying it on every row would drown the names. */
export function ArrivalsCard({
  arrivals,
  currency,
  names,
}: {
  arrivals: Arrivals;
  currency: string;
  /** Holding name by symbol. */
  names: Map<string, string>;
}) {
  const shown = arrivals.rows.slice(0, MAX_ROWS);
  const rest = arrivals.rows.slice(MAX_ROWS);
  const restTotal = rest.reduce((sum, r) => sum + r.amount, 0);
  const money = (n: number) => formatMoney({ amount: n.toFixed(2), currency });
  const total =
    arrivals.total < 10
      ? money(arrivals.total)
      : formatMoneyWhole({ amount: arrivals.total.toFixed(2), currency });
  return (
    <Card className="flex flex-col">
      <CardTitle
        as="h2"
        className="mb-4 flex-nowrap"
        meta={
          <Link href="/dividends" className="text-link">
            Calendar
          </Link>
        }
      >
        {headline(arrivals, total)}
      </CardTitle>
      {/* The rows share out the height of the card beside this one, within reason. */}
      <ul className="flex flex-1 flex-col">
        {shown.map((r) => (
          <li
            key={`${r.symbol}-${r.date}-${r.certainty}`}
            className="grid max-h-[76px] flex-1 content-center grid-cols-[60px_minmax(0,1fr)_auto] gap-x-3 gap-y-0.5 border-t border-hairline py-3.5 text-base"
          >
            <span className="text-muted-foreground">
              {formatDate(r.date, { year: "auto" }).replace(/, \d{4}$/, "")}
            </span>
            <Link
              href={`/asset/${encodeURIComponent(r.symbol)}`}
              className="truncate font-medium hover:underline"
            >
              {names.get(r.symbol) ?? r.symbol}
            </Link>
            <span className="font-semibold tabular-nums">{money(r.amount)}</span>
            {r.certainty === "estimated" && (
              <span className="col-start-2 inline-flex items-center gap-2 text-xs text-muted-foreground">
                <CertaintySwatch cert="estimated" />
                Estimated
              </span>
            )}
          </li>
        ))}
      </ul>
      {rest.length > 0 && (
        <p className="border-t border-hairline pt-3 text-sm text-muted-foreground">
          And {rest.length} more, {money(restTotal)} together.
        </p>
      )}
    </Card>
  );
}
