import { describe, it, expect, vi, afterEach } from "vitest";
import { screen } from "@testing-library/react";
import { renderWithClient } from "@/lib/test/render-with-client";
import AppLayout from "./layout";

// The shell's own chrome draws company logos too — the command palette lives in
// the sidebar. Stand each piece in with a logo so the test can see which side
// of the MediaPrefsProvider it landed on.
const navProps = vi.hoisted(() => ({ sidebar: [] as unknown[], mobile: [] as unknown[] }));
vi.mock("../../components/sidebar", async () => {
  const { CompanyLogo } = await import("../../components/company-logo");
  return {
    Sidebar: (props: unknown) => {
      navProps.sidebar.push(props);
      return <CompanyLogo website="https://www.apple.com" symbol="AAPL" />;
    },
  };
});
vi.mock("../../components/mobile-nav", async () => {
  const { CompanyLogo } = await import("../../components/company-logo");
  return {
    MobileNav: (props: unknown) => {
      navProps.mobile.push(props);
      return <CompanyLogo website="https://www.microsoft.com" symbol="MSFT" />;
    },
  };
});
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

  it("gives the sidebar and the mobile nav the user's logo setting, not the default", async () => {
    vi.stubEnv("NEXT_PUBLIC_LOGO_DEV_TOKEN", "");

    renderWithClient(await AppLayout({ children: <p>page</p> }));

    for (const name of ["AAPL logo", "MSFT logo"]) {
      const src = screen.getByRole("img", { name }).getAttribute("src") ?? "";
      expect(src).toMatch(/^https:\/\/img\.logo\.dev\//);
      expect(src).toContain("token=pk_mine");
    }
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
    navProps.sidebar.length = 0;
    navProps.mobile.length = 0;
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
    expect(navProps.sidebar.at(-1)).toEqual({ news: true });
    expect(navProps.mobile.at(-1)).toEqual({ news: true });
  });

  // YAHOO_ENABLED=false: nothing supplies headlines, so the page could only be
  // empty.
  it("drops News when the instance serves none", async () => {
    await render({ demo: false, news: false });
    expect(navProps.sidebar.at(-1)).toEqual({ news: false });
    expect(navProps.mobile.at(-1)).toEqual({ news: false });
  });

  it("drops News on the demo even if the API claimed it", async () => {
    await render({ demo: true, news: true });
    expect(navProps.sidebar.at(-1)).toEqual({ news: false });
  });
});
