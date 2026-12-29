import { describe, it, expect, vi, afterEach } from "vitest";
import { screen } from "@testing-library/react";
import { renderWithClient } from "@/lib/test/render-with-client";
import AppLayout from "./layout";

// The shell's own chrome draws company logos too — the command palette lives in
// the top bar. Stand each piece in with a logo so the test can see which side
// of the MediaPrefsProvider it landed on.
const navProps = vi.hoisted(() => ({ header: [] as unknown[], tabs: [] as unknown[] }));
vi.mock("next/navigation", () => ({ usePathname: () => "/" }));
vi.mock("../../components/app-header", async () => {
  const { CompanyLogo } = await import("../../components/company-logo");
  return {
    AppHeader: (props: unknown) => {
      navProps.header.push(props);
      return <CompanyLogo website="https://www.apple.com" symbol="AAPL" />;
    },
  };
});
vi.mock("../../components/section-tabs", () => ({
  SectionTabs: (props: unknown) => {
    navProps.tabs.push(props);
    return null;
  },
}));
vi.mock("../../components/providers-degraded-callout", () => ({
  ProvidersDegradedCallout: () => null,
}));
vi.mock("../../lib/api", () => ({
  clientApiBase: () => "http://localhost:3001",
  getPublicConfig: vi.fn().mockResolvedValue({
    allowSignup: false,
    hasAccounts: true,
    demo: false,
    news: true,
    mode: "invite_only",
  }),
  getUserSettings: vi.fn().mockResolvedValue({
    name: "Test User",
    displayCurrency: null,
    showCompanyLogos: true,
    showNewsThumbnails: false,
    logoDevToken: "pk_mine",
  }),
}));

describe("AppLayout media prefs", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("gives the top bar the user's logo setting, not the default", async () => {
    vi.stubEnv("NEXT_PUBLIC_LOGO_DEV_TOKEN", "");

    renderWithClient(await AppLayout({ children: <p>page</p> }));

    const src = screen.getByRole("img", { name: "AAPL logo" }).getAttribute("src") ?? "";
    expect(src).toMatch(/^https:\/\/img\.logo\.dev\//);
    expect(src).toContain("token=pk_mine");
  });
});

describe("AppLayout on the public demo", () => {
  it("says on every page that the portfolio is invented and nothing is saved", async () => {
    const api = await import("../../lib/api");
    vi.mocked(api.getPublicConfig).mockResolvedValueOnce({
      allowSignup: false,
      hasAccounts: true,
      demo: true,
      news: false,
      mode: "invite_only",
    });

    renderWithClient(await AppLayout({ children: <p>page</p> }));

    expect(screen.getByText(/investor we made up/)).toBeInTheDocument();
    expect(screen.getByText(/not financial, investment or tax advice/)).toBeInTheDocument();
    expect(screen.getByText(/nothing you change is saved/)).toBeInTheDocument();
  });

  it("shows no banner on an ordinary instance", async () => {
    renderWithClient(await AppLayout({ children: <p>page</p> }));
    expect(screen.queryByText(/investor we made up/)).not.toBeInTheDocument();
  });
});

describe("AppLayout navigation and news", () => {
  afterEach(() => {
    navProps.header.length = 0;
    navProps.tabs.length = 0;
  });

  const render = async (config: { demo: boolean; news: boolean }) => {
    const api = await import("../../lib/api");
    vi.mocked(api.getPublicConfig).mockResolvedValueOnce({
      allowSignup: false,
      hasAccounts: true,
      mode: "invite_only",
      ...config,
    });
    renderWithClient(await AppLayout({ children: <p>page</p> }));
  };

  it("offers News on an instance that serves it", async () => {
    await render({ demo: false, news: true });
    expect(navProps.header.at(-1)).toEqual({ news: true });
    expect(navProps.tabs.at(-1)).toEqual({ news: true });
  });

  // YAHOO_ENABLED=false: nothing supplies headlines, so the page could only be
  // empty.
  it("drops News when the instance serves none", async () => {
    await render({ demo: false, news: false });
    expect(navProps.header.at(-1)).toEqual({ news: false });
    expect(navProps.tabs.at(-1)).toEqual({ news: false });
  });

  it("drops News on the demo even if the API claimed it", async () => {
    await render({ demo: true, news: true });
    expect(navProps.header.at(-1)).toEqual({ news: false });
  });
});
