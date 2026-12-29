import { describe, expect, it } from "vitest";
import {
  addMonths,
  biggestMonth,
  incomeLead,
  incomeMonths,
  monthlyAverages,
  nextArrivals,
  nextMoney,
  type IncomeMonth,
} from "./home";
import type {
  CategoriesViewDTO,
  DashboardDTO,
  GoalViewDTO,
  IncomeStreamPointDTO,
  PaymentCertainty,
} from "./types";

const TODAY = "2026-12-15";

const point = (
  date: string,
  amount: string,
  certainty: PaymentCertainty,
  symbol = "KO",
): IncomeStreamPointDTO => ({ date, amount, certainty, symbol, currency: "EUR", headline: null });

describe("addMonths", () => {
  it.each([
    ["2026-12", 1, "2027-01"],
    ["2026-01", -1, "2025-12"],
    ["2026-12", -11, "2026-01"],
    ["2026-06", 0, "2026-06"],
  ])("%s plus %i is %s", (from, n, to) => expect(addMonths(from, n)).toBe(to));
});

describe("incomeMonths", () => {
  it("runs a year back to a year ahead, with this month closing the first half", () => {
    const months = incomeMonths([], TODAY, null);
    expect(months).toHaveLength(24);
    expect(months[0]!.month).toBe("2026-01");
    expect(months[11]!.month).toBe("2026-12");
    expect(months[23]!.month).toBe("2027-12");
  });

  it("adds payments up by certainty, after tax", () => {
    const months = incomeMonths(
      [
        point("2026-12-01", "10", "paid"),
        point("2026-12-20", "20", "confirmed"),
        point("2026-12-28", "30", "estimated"),
        point("2024-01-01", "999", "paid"), // before the window
      ],
      TODAY,
      25,
    );
    expect(months[11]).toMatchObject({ paid: 7.5, confirmed: 15, estimated: 22.5, total: 45 });
    expect(months.reduce((s, m) => s + m.total, 0)).toBe(45);
  });
});

describe("biggestMonth", () => {
  const month = (m: string, total: number): IncomeMonth => ({
    month: m,
    total,
    paid: 0,
    confirmed: 0,
    estimated: total,
  });

  it("names a coming month that stands clear of the next", () => {
    const months = [
      month("2026-05", 900), // already past
      month("2027-01", 100),
      month("2027-05", 300),
      month("2027-09", 120),
    ];
    expect(biggestMonth(months, TODAY)?.month).toBe("2027-05");
  });

  it("says nothing when the year is even, or there is little of it", () => {
    const even = [month("2027-01", 100), month("2027-02", 105), month("2027-03", 100)];
    expect(biggestMonth(even, TODAY)).toBeNull();
    expect(biggestMonth([month("2027-01", 100)], TODAY)).toBeNull();
  });
});

describe("nextArrivals", () => {
  it("skips what has been paid and what is past", () => {
    expect(
      nextArrivals(
        [point("2026-12-20", "5", "paid"), point("2026-12-01", "5", "estimated")],
        TODAY,
        null,
      ),
    ).toBeNull();
  });

  it("keeps to this month when at least three payments are left in it", () => {
    const got = nextArrivals(
      [
        ...["18", "20", "28"].map((d) => point(`2026-12-${d}`, "5", "confirmed")),
        point("2027-01-04", "50", "estimated"),
      ],
      TODAY,
      null,
    );
    expect(got).toMatchObject({ span: "within", month: "2026-12", total: 15 });
  });

  it("joins next month on when only one or two are left", () => {
    const got = nextArrivals(
      [point("2026-12-30", "5", "confirmed"), point("2027-01-04", "50", "estimated")],
      TODAY,
      null,
    );
    expect(got).toMatchObject({ span: "by", month: "2027-01", total: 55 });
    expect(got!.rows).toHaveLength(2);
  });

  it("jumps to the month of the next payment when the nearer ones are empty", () => {
    const got = nextArrivals([point("2027-03-04", "50", "estimated")], TODAY, 20);
    expect(got).toMatchObject({ span: "in", month: "2027-03", total: 40 });
  });
});

describe("incomeLead", () => {
  const dashboard = (over: Partial<DashboardDTO["income"]>, first = "2025-12-20") =>
    ({
      income: {
        projectedTwelveMonth: { amount: "3650", currency: "EUR" },
        trailingTwelveMonth: { amount: "3318.18", currency: "EUR" },
        dividendTaxRate: null,
        ...over,
      },
      incomeStream: [point(first, "5", "paid")],
    }) as DashboardDTO;

  it("says the same income per day, month and year", () => {
    const lead = incomeLead(dashboard({}), TODAY)!;
    expect(lead.perDay.amount).toBe("10.00");
    expect(lead.perMonth.amount).toBe("304.17");
    expect(lead.year.amount).toBe("3650.00");
    expect(lead.changePct).toBeCloseTo(10, 1);
    expect(lead.taxed).toBe(false);
  });

  it("takes the user's tax rate off, and says so", () => {
    const lead = incomeLead(dashboard({ dividendTaxRate: 20 }), TODAY)!;
    expect(lead.year.amount).toBe("2920.00");
    expect(lead.taxed).toBe(true);
  });

  it("makes no comparison without a full year behind it, or across currencies", () => {
    expect(incomeLead(dashboard({}, "2026-08-01"), TODAY)!.changePct).toBeNull();
    expect(
      incomeLead(dashboard({ trailingTwelveMonth: { amount: "9", currency: "USD" } }), TODAY)!
        .changePct,
    ).toBeNull();
  });

  it("has nothing to say when nothing is expected", () => {
    expect(incomeLead(dashboard({ projectedTwelveMonth: null }), TODAY)).toBeNull();
  });
});

describe("nextMoney", () => {
  const categories = (rows: [string, number, number | null][]) =>
    ({
      root: {
        children: rows.map(([name, actualPct, targetPct]) => ({ name, actualPct, targetPct })),
      },
    }) as unknown as CategoriesViewDTO;

  it("picks the category furthest below its own target", () => {
    const got = nextMoney(
      categories([
        ["Funds", 20, 30],
        ["Stocks", 38, 40],
        ["Cash", 42, 30],
      ]),
      { goal: { monthlyContribution: "400", currency: "EUR" } } as unknown as GoalViewDTO,
    );
    expect(got).toEqual({
      name: "Funds",
      actualPct: 20,
      targetPct: 30,
      amount: { amount: "400", currency: "EUR" },
    });
  });

  it("says nothing without targets, or when every one is met", () => {
    expect(nextMoney(categories([["Funds", 20, null]]), undefined)).toBeNull();
    expect(nextMoney(categories([["Funds", 29.6, 30]]), undefined)).toBeNull();
    expect(nextMoney(undefined, undefined)).toBeNull();
  });
});

describe("monthlyAverages", () => {
  const averages = (stream: IncomeStreamPointDTO[], tax: number | null = null) => {
    const months = incomeMonths(stream, TODAY, tax);
    const values = monthlyAverages(stream, months, tax);
    return new Map(months.map((m, i) => [m.month, values[i]]));
  };

  it("counts the twelve months ending there, including those before the chart", () => {
    const result = averages([
      point("2025-01-10", "600", "paid"), // out of every window shown
      point("2025-03-10", "120", "paid"), // in January's and February's
      point("2026-03-10", "240", "paid"),
    ]);
    expect(result.get("2026-02")).toBe(10);
    expect(result.get("2026-03")).toBe(20);
    expect(result.get("2027-02")).toBe(20);
    expect(result.get("2027-03")).toBe(0);
  });

  it("averages a young book over the months it has, after tax", () => {
    const result = averages(
      [point("2026-10-10", "100", "paid"), point("2026-12-10", "20", "paid")],
      25,
    );
    expect(result.get("2026-09")).toBeNull();
    expect(result.get("2026-10")).toBe(75);
    expect(result.get("2026-12")).toBe(30);
  });
});
