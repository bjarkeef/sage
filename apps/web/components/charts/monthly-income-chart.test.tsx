import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { incomeMonths } from "../../lib/home";
import { MonthlyIncomeChart } from "./monthly-income-chart";

const months = incomeMonths(
  [
    {
      date: "2026-11-10",
      amount: "40",
      certainty: "paid",
      symbol: "KO",
      currency: "EUR",
      headline: null,
    },
    {
      date: "2027-01-10",
      amount: "30",
      certainty: "confirmed",
      symbol: "KO",
      currency: "EUR",
      headline: null,
    },
    {
      date: "2027-01-20",
      amount: "20",
      certainty: "estimated",
      symbol: "O",
      currency: "EUR",
      headline: null,
    },
  ],
  "2026-12-15",
  null,
);
const chart = () => <MonthlyIncomeChart months={months} currentMonth="2026-12" currency="EUR" />;

describe("MonthlyIncomeChart", () => {
  it("carries every month and certainty in a table", () => {
    render(chart());
    const row = within(screen.getByRole("table")).getByRole("row", { name: /Jan 2027/ });
    expect(row).toHaveTextContent("€0.00€30.00€20.00");
    expect(screen.getAllByRole("row")).toHaveLength(25);
  });

  it("is read month by month with the arrow keys, from this month", () => {
    render(chart());
    const group = screen.getByRole("group", { name: /arrow keys/ });
    const live = () => group.querySelector("[aria-live]")!.textContent;
    fireEvent.keyDown(group, { key: "ArrowRight" });
    expect(live()).toBe("January 2027: €50.00");
    fireEvent.keyDown(group, { key: "ArrowLeft" });
    fireEvent.keyDown(group, { key: "ArrowLeft" });
    expect(live()).toBe("November 2026: €40.00");
    fireEvent.keyDown(group, { key: "Escape" });
    expect(live()).toBe("");
  });

  it("reads out the average with each month", () => {
    render(
      <MonthlyIncomeChart
        months={months}
        currentMonth="2026-12"
        currency="EUR"
        averages={months.map(() => 12.5)}
      />,
    );
    const group = screen.getByRole("group", { name: /arrow keys/ });
    fireEvent.keyDown(group, { key: "ArrowRight" });
    expect(group.querySelector("[aria-live]")).toHaveTextContent(
      "January 2027: €50.00, average per month €12.50",
    );
    expect(screen.getByRole("columnheader", { name: "Average per month" })).toBeInTheDocument();
  });
});
