"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@sage/ui";
import { activePlace, places } from "../lib/nav";

/** The five places along the bottom of a phone, where a thumb reaches them.
 *  From `md` up the top bar carries them and this is gone. */
export function MobileNav() {
  const current = activePlace(usePathname());
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-hairline bg-card px-1 pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      {places.map((place) => {
        const active = place === current;
        const Icon = place.icon;
        return (
          <Link
            key={place.href}
            href={place.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex min-h-15 flex-col items-center justify-center gap-0.5 text-tab tracking-[-0.02em]",
              active ? "font-semibold text-income" : "font-medium text-muted-foreground",
            )}
          >
            <Icon className="h-5 w-5" strokeWidth={1.8} />
            {place.label}
          </Link>
        );
      })}
    </nav>
  );
}
