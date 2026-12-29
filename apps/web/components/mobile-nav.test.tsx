import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

let pathname = "/";
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));

import { places } from "../lib/nav";
import { MobileNav } from "./mobile-nav";
import { SectionTabs } from "./section-tabs";

function renderNav(at = "/") {
  pathname = at;
  render(<MobileNav />);
  return screen.getByRole("navigation", { name: "Main" });
}

const current = (nav: HTMLElement) => within(nav).queryAllByRole("link", { current: "page" });

describe("MobileNav", () => {
  it("is the phone's navigation only: the top bar takes over from md up", () => {
    const bar = renderNav();
    expect(bar.className).toContain("md:hidden");
    expect(bar.className).toContain("fixed");
  });

  it("shows the five places and nothing else", () => {
    const names = within(renderNav())
      .getAllByRole("link")
      .map((a) => a.textContent);
    expect(names).toEqual(places.map((p) => p.label));
  });

  // "/" is a prefix of every route, so a startsWith test would light Home on
  // every page.
  it.each([
    ["/", "Home"],
    ["/holdings", "Portfolio"],
    ["/news", "Portfolio"],
    ["/asset/KO", "Portfolio"],
    ["/dividends", "Income"],
    ["/dividends/analytics", "Income"],
    ["/goal", "Goal"],
  ])("marks one place on %s", (path, label) => {
    const lit = current(renderNav(path));
    expect(lit).toHaveLength(1);
    expect(lit[0]).toHaveAccessibleName(label);
  });

  it("marks no place on a page outside all five", () => {
    expect(current(renderNav("/settings"))).toHaveLength(0);
  });
});

describe("SectionTabs", () => {
  const tabs = (at: string, news = true) => {
    pathname = at;
    render(<SectionTabs news={news} />);
    return screen.queryByRole("navigation");
  };

  // `/dividends` is a prefix of `/dividends/analytics`; only the page itself
  // may be marked.
  it("marks only the open page", () => {
    const lit = current(tabs("/dividends/analytics")!);
    expect(lit).toHaveLength(1);
    expect(lit[0]).toHaveAttribute("href", "/dividends/analytics");
  });

  it("leaves News out when the instance serves none", () => {
    expect(within(tabs("/holdings", false)!).queryByRole("link", { name: "News" })).toBeNull();
  });

  it("offers News when the instance serves it", () => {
    expect(within(tabs("/holdings")!).getByRole("link", { name: "News" })).toBeInTheDocument();
  });

  it.each(["/", "/goal", "/settings", "/asset/KO"])("draws nothing on %s", (path) => {
    expect(tabs(path)).toBeNull();
  });
});
