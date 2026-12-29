import { describe, expect, it } from "vitest";
import {
  accountItems,
  activePlace,
  activeSection,
  places,
  searchablePages,
  visibleSections,
} from "./nav";

const place = (label: string) => places.find((p) => p.label === label)!;

describe("places", () => {
  it("is five places, in reading order", () => {
    expect(places.map((p) => p.label)).toEqual([
      "Home",
      "Portfolio",
      "Income",
      "Performance",
      "Goal",
    ]);
  });

  // The menu went from twelve entries to five. None of the twelve pages may
  // have become unreachable on the way.
  it("still reaches every page the old menu listed", () => {
    const reachable = new Set([
      ...places.map((p) => p.href),
      ...places.flatMap((p) => p.sections.map((s) => s.href)),
      ...accountItems.map((i) => i.href),
    ]);
    for (const href of [
      "/",
      "/holdings",
      "/goal",
      "/diversification",
      "/categories",
      "/performance",
      "/corporate-actions",
      "/news",
      "/import",
      "/dividends",
      "/dividends/analytics",
      "/settings",
    ]) {
      expect(reachable, `${href} is unreachable`).toContain(href);
    }
  });

  it("opens a place on its first section", () => {
    for (const p of places.filter((x) => x.sections.length > 0)) {
      expect(p.sections[0]!.href).toBe(p.href);
    }
  });
});

describe("activePlace", () => {
  it.each([
    ["/", "Home"],
    ["/holdings", "Portfolio"],
    ["/news/abc", "Portfolio"],
    ["/asset/AAPL", "Portfolio"],
    ["/custom-holding/new", "Portfolio"],
    ["/dividends", "Income"],
    ["/dividends/analytics", "Income"],
    ["/goal", "Goal"],
  ])("%s belongs to %s", (path, label) => {
    expect(activePlace(path)?.label).toBe(label);
  });

  it("claims nothing for the account pages, or for a longer word", () => {
    expect(activePlace("/settings")).toBeNull();
    expect(activePlace("/newsletter")).toBeNull();
  });
});

describe("activeSection", () => {
  it("marks only the deepest section on a nested route", () => {
    expect(activeSection(place("Income"), "/dividends/analytics")?.label).toBe("Overview");
    expect(activeSection(place("Income"), "/dividends")?.label).toBe("Calendar");
  });
});

describe("news", () => {
  it("leaves only News out when the instance serves no headlines", () => {
    expect(visibleSections(place("Portfolio"), false).map((s) => s.label)).toEqual([
      "Holdings",
      "Allocation",
      "Categories",
    ]);
    expect(searchablePages(false).map((p) => p.href)).not.toContain("/news");
    expect(searchablePages(true)).toHaveLength(searchablePages(false).length + 1);
  });
});
