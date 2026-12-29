import Link from "next/link";
import { Card, CardTitle, cn } from "@sage/ui";
import { formatMoneyWhole, moneyToNumber } from "../../lib/format";
import type { PositionDTO } from "../../lib/types";

const SHOWN = 5;

export function LargestHoldingsCard({ positions }: { positions: PositionDTO[] }) {
  const top = [...positions]
    .sort(
      (a, b) =>
        (b.marketValue ? moneyToNumber(b.marketValue) : -Infinity) -
        (a.marketValue ? moneyToNumber(a.marketValue) : -Infinity),
    )
    .slice(0, SHOWN);
  return (
    <Card>
      <CardTitle
        as="h2"
        className="mb-3 flex-nowrap"
        meta={
          <Link href="/holdings" className="text-link">
            {positions.length > SHOWN ? `All ${positions.length}` : "Holdings"}
          </Link>
        }
      >
        {positions.length > SHOWN ? "Your largest holdings" : "Your holdings"}
      </CardTitle>
      <table className="w-full table-fixed text-sm tabular-nums">
        <thead>
          <tr className="text-xs text-muted-foreground">
            <th scope="col" className="py-2.5 pr-3 text-left font-medium">
              Holding
            </th>
            <th scope="col" className="w-[28%] py-2.5 pr-3 text-right font-medium">
              Value
            </th>
            <th scope="col" className="w-[26%] py-2.5 text-right font-medium">
              Price change
            </th>
          </tr>
        </thead>
        <tbody>
          {top.map((p) => (
            <tr key={p.symbol} className="border-t border-hairline">
              <th scope="row" className="truncate py-3 pr-3 text-left font-medium">
                <Link href={`/asset/${encodeURIComponent(p.symbol)}`} className="hover:underline">
                  {p.name}
                </Link>
              </th>
              <td className="py-3 pr-3 text-right">
                {p.marketValue ? formatMoneyWhole(p.marketValue) : "No price"}
              </td>
              <td
                className={cn(
                  "py-3 text-right",
                  (p.gainLossPercent ?? 0) < 0 && "font-semibold text-loss",
                )}
              >
                {p.gainLossPercent == null
                  ? "–"
                  : `${p.gainLossPercent > 0 ? "+" : p.gainLossPercent < 0 ? "−" : ""}${Math.abs(p.gainLossPercent).toFixed(1)}%`}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
