"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { PageShell, cn } from "@sage/ui";
import { activePlace, activeSection, visibleSections } from "../lib/nav";

/** The pages inside the current place. Nothing on a place with one page, and
 *  nothing on a single holding, which has its own way back. */
export function SectionTabs({ news = true }: { news?: boolean }) {
  const pathname = usePathname();
  const place = activePlace(pathname);
  const current = place && activeSection(place, pathname);
  if (!place || !current) return null;
  return (
    <PageShell animate={false}>
      <nav aria-label={place.label} className="-mx-1 mb-6 overflow-x-auto px-1">
        <div className="inline-flex gap-0.5 rounded-full bg-muted p-1">
          {visibleSections(place, news).map((section) => {
            const active = section.href === current.href;
            return (
              <Link
                key={section.href}
                href={section.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-9 items-center whitespace-nowrap rounded-full px-3 text-xs sm:px-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  active
                    ? "bg-surface-selected font-semibold text-foreground"
                    : "font-medium text-muted-foreground hover:text-foreground",
                )}
              >
                {section.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </PageShell>
  );
}
