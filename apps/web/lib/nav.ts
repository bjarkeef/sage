import {
  House,
  Layers,
  ChartColumn,
  TrendingUp,
  Target,
  Upload,
  Split,
  PieChart,
  Shapes,
  Newspaper,
  CalendarDays,
  Settings as SettingsIcon,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
}

export interface NavPlace extends NavItem {
  /** The pages inside this place, first one first. A place with one page has none. */
  sections: NavItem[];
  /** Other routes that belong here without being a tab, such as one holding. */
  owns?: string[];
}

/** The five places. The top bar and the phone's bottom bar both draw exactly
 *  these; anything else is a page inside one of them or under the account
 *  button. */
export const places: NavPlace[] = [
  { label: "Home", href: "/", icon: House, sections: [] },
  {
    label: "Portfolio",
    href: "/holdings",
    icon: Layers,
    sections: [
      { label: "Holdings", href: "/holdings", icon: Layers },
      { label: "Allocation", href: "/diversification", icon: PieChart },
      { label: "Categories", href: "/categories", icon: Shapes },
      { label: "News", href: "/news", icon: Newspaper },
    ],
    owns: ["/asset", "/custom-holding"],
  },
  {
    label: "Income",
    href: "/dividends/analytics",
    icon: ChartColumn,
    sections: [
      { label: "Overview", href: "/dividends/analytics", icon: ChartColumn },
      { label: "Calendar", href: "/dividends", icon: CalendarDays },
    ],
  },
  { label: "Performance", href: "/performance", icon: TrendingUp, sections: [] },
  { label: "Goal", href: "/goal", icon: Target, sections: [] },
];

/** Pages for running Sage rather than reading it, under the account button. */
export const accountItems: NavItem[] = [
  { label: "Settings", href: "/settings", icon: SettingsIcon },
  { label: "Import", href: "/import", icon: Upload },
  { label: "Corporate actions", href: "/corporate-actions", icon: Split },
];

/** Left out when the instance serves no headlines: the public demo, and one
 *  run with YAHOO_ENABLED=false. News could only ever be empty there. */
const NEWS_HREF = "/news";

export function visibleSections(place: NavPlace, news: boolean): NavItem[] {
  return news ? place.sections : place.sections.filter((s) => s.href !== NEWS_HREF);
}

/** Every page by name, for the search palette. Sections that share a word with
 *  nothing else keep it; "Overview" and "Calendar" say what they are of. */
export function searchablePages(news: boolean): NavItem[] {
  return [
    ...places.flatMap((p) =>
      p.sections.length === 0
        ? [p]
        : visibleSections(p, news).map((s) =>
            p.label === "Income" ? { ...s, label: `Income ${s.label.toLowerCase()}` } : s,
          ),
    ),
    ...accountItems,
  ];
}

function under(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** The section that owns a path. The longest match wins: `/dividends` is a
 *  prefix of `/dividends/analytics`, and only one tab may be current. */
export function activeSection(place: NavPlace, pathname: string): NavItem | null {
  return (
    place.sections
      .filter((s) => under(pathname, s.href))
      .sort((a, b) => b.href.length - a.href.length)[0] ?? null
  );
}

export function activePlace(pathname: string): NavPlace | null {
  return (
    places.find(
      (p) =>
        under(pathname, p.href) ||
        activeSection(p, pathname) !== null ||
        (p.owns ?? []).some((href) => under(pathname, href)),
    ) ?? null
  );
}
