import type { ReactNode } from "react";
import { PageShell } from "@sage/ui";
import { Sidebar } from "../../components/sidebar";
import { MobileNav } from "../../components/mobile-nav";
import { DisplayCurrencyProvider } from "../../components/display-currency-context";
import { MediaPrefsProvider } from "../../components/media-prefs-context";
import { ProvidersDegradedCallout } from "../../components/providers-degraded-callout";
import { DemoBanner } from "../../components/demo-banner";
import { DemoReadOnlyNotice } from "../../components/demo-read-only-notice";
import { AppDisclaimer } from "../../components/app-disclaimer";
import { getPublicConfig, getUserSettings } from "../../lib/api";
import type { UserSettingsDTO } from "../../lib/types";

export default async function AppLayout({ children }: { children: ReactNode }) {
  // Only the demo and news flags are read here; a failure means "not a demo,
  // with news", which is the right answer for a stock instance.
  let demo = false;
  let news = true;
  try {
    const config = await getPublicConfig();
    demo = config.demo;
    news = config.news && !demo;
  } catch {
    demo = false;
  }
  let settings: UserSettingsDTO;
  try {
    settings = await getUserSettings();
  } catch {
    settings = {
      name: "Test User",
      displayCurrency: null,
      overviewPrefs: {
        brief: true,
        paydayGreeting: true,
        marketState: true,
        incomeRoom: true,
        portfolioRoom: true,
        statStrip: false,
        goalBand: true,
        performanceCard: true,
        incomeCard: true,
        portfolioCard: true,
        upcomingCard: true,
        tapeMotion: true,
      },
      dividendTaxRate: null,
      autoAddDividends: true,
      allowNegativeDividendGrowth: true,
      showCompanyLogos: false,
      showNewsThumbnails: false,
      logoDevToken: null,
    };
  }

  return (
    // Around the whole shell, not just <main>: the sidebar's command palette
    // and the mobile nav draw company logos too, and outside the provider they
    // would read its default and stay on initials whatever the user chose.
    <MediaPrefsProvider
      initial={{
        showCompanyLogos: settings.showCompanyLogos,
        showNewsThumbnails: settings.showNewsThumbnails,
        logoDevToken: settings.logoDevToken,
      }}
    >
      <div className="flex h-screen">
        <Sidebar news={news} />
        {/* Bottom padding below md clears the fixed tab bar plus the iPhone home
            indicator, so the last row of a page is never trapped underneath it. */}
        <main className="relative flex-1 overflow-y-auto py-7 pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-7">
          <DisplayCurrencyProvider value={settings.displayCurrency}>
            {/* A container, so a single element can measure the full content
                width and escape the centred column — see the overview's plot.
                A container query rather than `100vw`: the sidebar is part of the
                viewport and not part of this, so vw units would push the plot
                under it and put a horizontal scrollbar on every page. */}
            <div className="@container/main">
              <PageShell>
                {demo && (
                  <div className="mb-4">
                    <DemoBanner />
                  </div>
                )}
                <ProvidersDegradedCallout />
              </PageShell>
              {demo && <DemoReadOnlyNotice />}
              {children}
              <AppDisclaimer />
            </div>
          </DisplayCurrencyProvider>
        </main>
        <MobileNav news={news} />
      </div>
    </MediaPrefsProvider>
  );
}
