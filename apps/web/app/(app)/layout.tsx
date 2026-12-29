import type { ReactNode } from "react";
import { PageShell } from "@sage/ui";
import { AppHeader } from "../../components/app-header";
import { MobileNav } from "../../components/mobile-nav";
import { SectionTabs } from "../../components/section-tabs";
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
      dividendTaxRate: null,
      autoAddDividends: true,
      allowNegativeDividendGrowth: true,
      showCompanyLogos: false,
      showNewsThumbnails: false,
      logoDevToken: null,
    };
  }

  return (
    // Around the whole shell, not just the page: the search palette draws
    // company logos too, and outside the provider it would stay on initials.
    <MediaPrefsProvider
      initial={{
        showCompanyLogos: settings.showCompanyLogos,
        showNewsThumbnails: settings.showNewsThumbnails,
        logoDevToken: settings.logoDevToken,
      }}
    >
      <DisplayCurrencyProvider value={settings.displayCurrency}>
        {/* One scroller. Bottom padding below md clears the fixed tab bar and the
            iPhone home indicator. */}
        <div className="h-dvh overflow-y-auto pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-10">
          <AppHeader news={news} />
          <main className="@container/main pt-4 md:pt-8">
            <PageShell>
              {demo && (
                <div className="mb-4">
                  <DemoBanner />
                </div>
              )}
              <ProvidersDegradedCallout />
            </PageShell>
            {demo && <DemoReadOnlyNotice />}
            <SectionTabs news={news} />
            {children}
            <AppDisclaimer />
          </main>
        </div>
        <MobileNav />
      </DisplayCurrencyProvider>
    </MediaPrefsProvider>
  );
}
