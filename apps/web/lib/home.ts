import { netFactor } from "./dividend-tax";
import type {
  CategoriesViewDTO,
  DashboardDTO,
  GoalViewDTO,
  IncomeStreamPointDTO,
  MoneyDTO,
  PaymentCertainty,
} from "./types";

/** What Home says, worked out apart from how it looks. Nothing here formats
 *  money or reads a clock: "today" is always an argument. */

const MONTHS_EACH_WAY = 12;

/** "2026-12" plus n months. */
export function addMonths(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const index = y * 12 + (m - 1) + n;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
}

export interface IncomeMonth {
  /** "2026-12" */
  month: string;
  paid: number;
  confirmed: number;
  estimated: number;
  total: number;
}

/** Twelve months ending with this one, then the twelve after it, after tax.
 *  This month sits at the end of the first half and may hold money that has
 *  not arrived yet; its segments say which. */
export function incomeMonths(
  stream: IncomeStreamPointDTO[],
  todayISO: string,
  taxRate: number | null,
  each = MONTHS_EACH_WAY,
): IncomeMonth[] {
  const net = netFactor(taxRate);
  const current = todayISO.slice(0, 7);
  const months = Array.from({ length: each * 2 }, (_, i) => ({
    month: addMonths(current, i - (each - 1)),
    paid: 0,
    confirmed: 0,
    estimated: 0,
    total: 0,
  }));
  const byMonth = new Map(months.map((m) => [m.month, m]));
  for (const point of stream) {
    const row = byMonth.get(point.date.slice(0, 7));
    if (!row) continue;
    const amount = Number(point.amount) * net;
    row[point.certainty] += amount;
    row.total += amount;
  }
  return months;
}

/** The average dividend per month as it stood in each of `months`: the twelve
 *  months ending there, so a big April does not move it, only a real change in
 *  what the portfolio pays does. A younger book averages the months it has. */
export function monthlyAverages(
  stream: IncomeStreamPointDTO[],
  months: IncomeMonth[],
  taxRate: number | null,
): (number | null)[] {
  const net = netFactor(taxRate);
  const byMonth = new Map<string, number>();
  for (const p of stream) {
    const month = p.date.slice(0, 7);
    byMonth.set(month, (byMonth.get(month) ?? 0) + Number(p.amount) * net);
  }
  const first = [...byMonth.keys()].sort()[0];
  return months.map(({ month }) => {
    if (first === undefined || month < first) return null;
    let sum = 0;
    let count = 0;
    for (let m = month; count < 12 && m >= first; m = addMonths(m, -1)) {
      sum += byMonth.get(m) ?? 0;
      count += 1;
    }
    return sum / count;
  });
}

/** The coming month that stands clear of the rest, or null when the year is
 *  even enough that naming one would be noise. */
export function biggestMonth(months: IncomeMonth[], todayISO: string): IncomeMonth | null {
  const current = todayISO.slice(0, 7);
  const ahead = months.filter((m) => m.month > current && m.total > 0);
  if (ahead.length < 3) return null;
  const [first, second] = [...ahead].sort((a, b) => b.total - a.total);
  return first!.total >= second!.total * 1.1 ? first! : null;
}

export interface Arrival {
  date: string;
  symbol: string;
  amount: number;
  certainty: PaymentCertainty;
}

export interface Arrivals {
  /** "within": the rest of this month. "in": one later month, nothing before
   *  it. "by": this month and the next together. */
  span: "within" | "in" | "by";
  month: string;
  total: number;
  rows: Arrival[];
}

/** The next month of payments worth listing. What is left of this month on its
 *  own when there are at least three; with one or two left, next month joins
 *  them, so the card neither drops a payment nor shows a single row. */
export function nextArrivals(
  stream: IncomeStreamPointDTO[],
  todayISO: string,
  taxRate: number | null,
): Arrivals | null {
  const net = netFactor(taxRate);
  const ahead: Arrival[] = stream
    .filter((p) => p.certainty !== "paid" && p.date >= todayISO)
    .map((p) => ({
      date: p.date,
      symbol: p.symbol,
      amount: Number(p.amount) * net,
      certainty: p.certainty,
    }))
    .sort((a, b) => a.date.localeCompare(b.date));
  if (ahead.length === 0) return null;

  const current = todayISO.slice(0, 7);
  const following = addMonths(current, 1);
  const inMonth = (month: string) => ahead.filter((a) => a.date.startsWith(month));
  const left = inMonth(current);
  const next = inMonth(following);

  let span: Arrivals["span"];
  let month: string;
  let rows: Arrival[];
  if (left.length >= 3 || (left.length > 0 && next.length === 0)) {
    [span, month, rows] = ["within", current, left];
  } else if (left.length > 0) {
    [span, month, rows] = ["by", following, [...left, ...next]];
  } else {
    month = ahead[0]!.date.slice(0, 7);
    [span, rows] = ["in", inMonth(month)];
  }
  return { span, month, rows, total: rows.reduce((sum, r) => sum + r.amount, 0) };
}

export interface IncomeLead {
  perDay: MoneyDTO;
  perMonth: MoneyDTO;
  year: MoneyDTO;
  /** The next 12 months against the last 12, in percent. Null when Sage has not
   *  seen a full past year, where growth would mostly be the book filling up. */
  changePct: number | null;
  taxed: boolean;
}

export function incomeLead(dashboard: DashboardDTO, todayISO: string): IncomeLead | null {
  const { projectedTwelveMonth, trailingTwelveMonth, dividendTaxRate } = dashboard.income;
  const forward = projectedTwelveMonth ? Number(projectedTwelveMonth.amount) : 0;
  if (!projectedTwelveMonth || forward <= 0) return null;
  const net = netFactor(dividendTaxRate);
  const currency = projectedTwelveMonth.currency;
  const trailing =
    trailingTwelveMonth?.currency === currency ? Number(trailingTwelveMonth.amount) : 0;
  const first = dashboard.incomeStream[0]?.date;
  const fullYear = first !== undefined && first.slice(0, 7) <= addMonths(todayISO.slice(0, 7), -11);
  return {
    perDay: { amount: ((forward * net) / 365).toFixed(2), currency },
    perMonth: { amount: ((forward * net) / 12).toFixed(2), currency },
    year: { amount: (forward * net).toFixed(2), currency },
    changePct: fullYear && trailing > 0 ? (forward / trailing - 1) * 100 : null,
    taxed: dividendTaxRate != null,
  };
}

export interface NextMoney {
  name: string;
  actualPct: number;
  targetPct: number;
  /** The goal's monthly contribution, when there is one. */
  amount: MoneyDTO | null;
}

/** The user's own category furthest below the target they set for it. */
export function nextMoney(
  categories: CategoriesViewDTO | undefined,
  goal: GoalViewDTO | undefined,
): NextMoney | null {
  const behind = (categories?.root.children ?? [])
    .filter((c) => c.targetPct != null && c.targetPct - c.actualPct >= 1)
    .sort((a, b) => b.targetPct! - b.actualPct - (a.targetPct! - a.actualPct))[0];
  if (!behind) return null;
  const monthly = Number(goal?.goal?.monthlyContribution ?? 0);
  return {
    name: behind.name,
    actualPct: behind.actualPct,
    targetPct: behind.targetPct!,
    amount: monthly > 0 ? { amount: String(monthly), currency: goal!.goal!.currency } : null,
  };
}
