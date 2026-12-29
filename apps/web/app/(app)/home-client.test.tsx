import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeTestQueryClient, renderWithClient } from "@/lib/test/render-with-client";
import type { DashboardDTO, GoalViewDTO } from "@/lib/types";

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getDashboard: vi.fn(),
  getGoal: vi.fn(),
  getCategoriesView: vi.fn(),
  getPortfolioHistory: vi.fn(),
}));
vi.mock("../../components/transaction-dialog", () => ({
  TransactionDialog: ({ triggerLabel = "Add transaction" }: { triggerLabel?: string }) => (
    <button>{triggerLabel}</button>
  ),
}));

import * as api from "@/lib/api";
import { HomeClient } from "./home-client";

const eur = (amount: string) => ({ amount, currency: "EUR" });
const day = 86_400_000;
const iso = (offset: number) => new Date(Date.now() + offset * day).toISOString().slice(0, 10);

function dashboard(over: Partial<DashboardDTO> = {}): DashboardDTO {
  return {
    displayCurrency: "EUR",
    positions: [
      { symbol: "KO", name: "Coca-Cola", marketValue: eur("6000"), currency: "EUR" },
      { symbol: "MSFT", name: "Microsoft", marketValue: eur("4000"), currency: "EUR" },
    ],
    subtotalsByCurrency: [{ marketValue: eur("10000") }],
    todayChange: { amount: eur("-25"), percent: -0.25 },
    totalReturn: null,
    ytdTwr: 0.042,
    ytdTwrIncomplete: false,
    relative: null,
    benchmarkYtdTwr: null,
    income: {
      projectedTwelveMonth: eur("3650"),
      trailingTwelveMonth: eur("3318.18"),
      dividendTaxRate: null,
    },
    incomeStream: [
      { date: iso(-360), amount: "50", certainty: "paid", symbol: "KO", currency: "EUR" },
      { date: iso(45), amount: "80", certainty: "confirmed", symbol: "KO", currency: "EUR" },
    ],
    upcomingDividends: [],
    recentDividends: [],
    history: {
      points: [
        { date: iso(-2), value: eur("9000"), invested: eur("8000") },
        { date: iso(-1), value: eur("10000"), invested: eur("8000") },
      ],
      stalePrices: [],
    },
    ...over,
  } as unknown as DashboardDTO;
}

const goal = (over: object = {}, result: object = {}) =>
  ({
    goal: {
      type: "passive_income",
      amount: "7300",
      currency: "EUR",
      targetYear: 2040,
      monthlyContribution: "400",
      ...over,
    },
    defaults: null,
    result: {
      netMode: false,
      currency: "EUR",
      progressPct: 50,
      currentMetric: "3650.00",
      goalAtTargetYear: "7300.00",
      targetYear: 2040,
      achievedInYears: 8,
      achievedYear: 2034,
      scenarios: [{ id: "portfolio", params: { monthlyContribution: "400" }, rows: [] }],
      ...result,
    },
  }) as unknown as GoalViewDTO;

function renderHome(data = dashboard()) {
  vi.mocked(api.getDashboard).mockResolvedValue(data);
  return renderWithClient(<HomeClient />, makeTestQueryClient());
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(api.getGoal).mockResolvedValue(goal());
  vi.mocked(api.getCategoriesView).mockResolvedValue({
    root: { children: [{ name: "Funds", actualPct: 20, targetPct: 30 }] },
  } as never);
});

describe("Home", () => {
  it("opens with the income a month, a year and a day as separate figures", async () => {
    renderHome();
    expect(
      await screen.findByRole("heading", { level: 1, name: "Your dividends before tax" }),
    ).toBeInTheDocument();
    const figure = (name: string) => screen.getByText(name).parentElement!;
    expect(figure("Average a month")).toHaveTextContent("€304");
    expect(figure("Next 12 months")).toHaveTextContent("€3,650Up 10% on the last 12");
    expect(figure("A day")).toHaveTextContent("€10");
    expect(await within(figure("A day")).findByText("Your goal is €20.00")).toBeInTheDocument();
  });

  it("says where the average line stands and where it ends", async () => {
    renderHome();
    expect(await screen.findByText(/^Your average is/)).toHaveTextContent(
      /Your average is €\d+ a month now, and should/,
    );
  });

  it("sets daily income against the goal", async () => {
    renderHome();
    const title = await screen.findByRole("heading", { name: "50% of the way to your goal" });
    const card = title.closest<HTMLElement>("[data-card]")!;
    expect(within(card).getByText("€10.00 a day")).toBeInTheDocument();
    expect(within(card).getByText("€20.00 a day")).toBeInTheDocument();
    expect(card).toHaveTextContent("Your goal is €608 a month.");
    expect(card).toHaveTextContent("Keep adding €400 a month and you should get there around 2034");
  });

  it("says when the goal is counted with inflation", async () => {
    vi.mocked(api.getGoal).mockResolvedValue(goal({ amount: "6000" }));
    renderHome();
    expect(
      await screen.findByText(/Your goal is €500 a month, counted with inflation up to 2040/),
    ).toBeInTheDocument();
  });

  it("offers to set a goal when there is none", async () => {
    vi.mocked(api.getGoal).mockResolvedValue({ goal: null, defaults: null, result: null });
    renderHome();
    expect(await screen.findByRole("link", { name: "Set a goal" })).toHaveAttribute(
      "href",
      "/goal",
    );
  });

  it("points the next money at the category furthest below target", async () => {
    renderHome();
    expect(await screen.findByText("Your next €400 fits in Funds.")).toBeInTheDocument();
  });

  it("leads with the value when nothing held pays a dividend", async () => {
    renderHome(
      dashboard({
        incomeStream: [],
        income: { projectedTwelveMonth: null, trailingTwelveMonth: null, dividendTaxRate: null },
      } as never),
    );
    expect(
      await screen.findByRole("heading", { level: 1, name: "Your portfolio is worth €10,000." }),
    ).toBeInTheDocument();
    // Said once: the card below does not repeat the headline.
    expect(screen.getAllByText(/€10,000/)).toHaveLength(1);
    expect(screen.queryByText(/month by month/)).not.toBeInTheDocument();
  });

  it("adds no totals across currencies, and says how to get one", async () => {
    renderHome(
      dashboard({
        displayCurrency: null,
        subtotalsByCurrency: [
          { marketValue: eur("10000") },
          { marketValue: { amount: "500", currency: "USD" } },
        ],
      } as never),
    );
    expect(await screen.findByText("Your portfolio is in 2 currencies")).toBeInTheDocument();
    expect(screen.getByText(/This counts payments in EUR only/)).toBeInTheDocument();
  });

  it("welcomes a new account with a way in, and nothing else", async () => {
    renderHome(
      dashboard({
        positions: [],
        incomeStream: [],
        subtotalsByCurrency: [],
        history: { points: [] },
      } as never),
    );
    expect(await screen.findByRole("link", { name: "Import from a broker CSV" })).toHaveAttribute(
      "href",
      "/import",
    );
    expect(screen.queryByText(/your goal/)).not.toBeInTheDocument();
  });

  it("offers a retry when the dashboard cannot be loaded", async () => {
    vi.mocked(api.getDashboard).mockRejectedValueOnce(new Error("down"));
    vi.mocked(api.getDashboard).mockResolvedValue(dashboard());
    renderWithClient(<HomeClient />, makeTestQueryClient());
    fireEvent.click(await screen.findByRole("button", { name: /retry|try again/i }));
    expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent("Your dividends");
  });

  it("asks for a longer history only when the range is changed", async () => {
    vi.mocked(api.getPortfolioHistory).mockResolvedValue(dashboard().history);
    renderHome();
    fireEvent.click(await screen.findByRole("radio", { name: "All" }));
    await waitFor(() => expect(api.getPortfolioHistory).toHaveBeenCalledWith("ALL", "EUR"));
    expect(api.getPortfolioHistory).toHaveBeenCalledTimes(1);
  });
});
