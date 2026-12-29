"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { PenLine, Search, Shapes, Upload, type LucideIcon } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
  SageMark,
  ThemeToggle,
  buttonVariants,
  cn,
} from "@sage/ui";
import { authClient } from "../lib/auth-client";
import { getUserSettings } from "../lib/api";
import { accountItems, activePlace, places } from "../lib/nav";
import { qk } from "../lib/query/keys";
import { CurrencyPicker } from "./currency-picker";
import { useDisplayCurrency } from "./display-currency-context";
import { SignOutButton } from "./sign-out-button";
import { TransactionDialog } from "./transaction-dialog";

const CommandPalette = dynamic(() => import("./command-palette").then((m) => m.CommandPalette), {
  ssr: false,
});

const menuRow =
  "flex min-h-11 w-full items-center gap-3 rounded-control px-3 text-left text-sm transition-colors hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

const roundButton =
  "flex h-11 w-11 items-center justify-center rounded-full text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function MenuLink({
  href,
  icon: Icon,
  children,
  onSelect,
}: {
  href: string;
  icon: LucideIcon;
  children: React.ReactNode;
  onSelect: () => void;
}) {
  return (
    <Link href={href} onClick={onSelect} className={menuRow}>
      <Icon className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} />
      {children}
    </Link>
  );
}

function AddMenu() {
  const [open, setOpen] = React.useState(false);
  const [adding, setAdding] = React.useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button type="button" className={buttonVariants()}>
            Add
          </button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-64 p-2">
          <button
            type="button"
            className={menuRow}
            onClick={() => {
              close();
              setAdding(true);
            }}
          >
            <PenLine className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} />A transaction
          </button>
          <MenuLink href="/import" icon={Upload} onSelect={close}>
            From a broker CSV
          </MenuLink>
          <MenuLink href="/custom-holding/new" icon={Shapes} onSelect={close}>
            A custom holding
          </MenuLink>
        </PopoverContent>
      </Popover>
      {/* Beside the menu, not inside it: the menu unmounts as the dialog opens. */}
      <TransactionDialog mode="add" open={adding} onOpenChange={setAdding} />
    </>
  );
}

function AccountMenu() {
  const [open, setOpen] = React.useState(false);
  const { data: session } = authClient.useSession();
  const serverCurrency = useDisplayCurrency();
  // Read, never fetched from here: the layout already sent the currency, and
  // this only follows a change made on this or another page.
  const { data: settings } = useQuery({
    queryKey: qk.userSettings(),
    queryFn: getUserSettings,
    enabled: false,
  });
  const email = session?.user?.email ?? "";
  const name = session?.user?.name?.trim() || email;
  const close = () => setOpen(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Account"
          className={cn(roundButton, "bg-surface-active text-sm font-semibold")}
        >
          <span suppressHydrationWarning>{name ? name[0]!.toUpperCase() : "?"}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 p-2">
        {email && <p className="truncate px-3 pb-2 pt-1 text-xs text-muted-foreground">{email}</p>}
        {accountItems.map(({ href, icon, label }) => (
          <MenuLink key={href} href={href} icon={icon} onSelect={close}>
            {label}
          </MenuLink>
        ))}
        <div className="my-2 border-t border-hairline" />
        <div className="flex min-h-11 items-center justify-between px-3 text-sm">
          Currency
          <CurrencyPicker
            key={String(settings?.displayCurrency ?? serverCurrency)}
            initialCurrency={settings ? settings.displayCurrency : serverCurrency}
          />
        </div>
        <div className="flex min-h-11 items-center justify-between px-3 text-sm">
          Light or dark
          <ThemeToggle />
        </div>
        <div className="my-2 border-t border-hairline" />
        <SignOutButton />
      </PopoverContent>
    </Popover>
  );
}

/** The bar over every page: the five places, search, Add, and the account. On a
 *  phone the places move to the bottom bar (`MobileNav`). */
export function AppHeader({ news = true }: { news?: boolean }) {
  const pathname = usePathname();
  const current = activePlace(pathname);
  return (
    <>
      <CommandPalette news={news} />
      <header className="sticky top-0 z-30 bg-background/95 backdrop-blur-sm">
        <div className="mx-auto flex w-full max-w-page items-center justify-between gap-4 px-4 py-3 sm:px-8 md:py-[18px]">
          <Link href="/" className="flex min-h-11 items-center gap-2.5 text-lg font-semibold">
            <SageMark size={24} color="var(--income)" />
            Sage
          </Link>
          <nav aria-label="Main" className="hidden gap-1 md:flex">
            {places.map((place) => {
              const active = place === current;
              return (
                <Link
                  key={place.href}
                  href={place.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-11 items-center rounded-full px-3 text-base transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:px-4",
                    active
                      ? "bg-surface-active font-semibold text-foreground"
                      : "font-medium text-muted-foreground hover:text-foreground",
                  )}
                >
                  {place.label}
                </Link>
              );
            })}
          </nav>
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              aria-label="Search"
              title="Search (Ctrl or ⌘ K)"
              onClick={() =>
                document.dispatchEvent(new KeyboardEvent("keydown", { key: "k", metaKey: true }))
              }
              className={cn(roundButton, "hover:bg-surface-hover")}
            >
              <Search className="h-5 w-5" strokeWidth={1.8} />
            </button>
            <AddMenu />
            <AccountMenu />
          </div>
        </div>
      </header>
    </>
  );
}
