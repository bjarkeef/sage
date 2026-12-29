import "./globals.css";
import type { ReactNode } from "react";
import { Hanken_Grotesk, Newsreader } from "next/font/google";
import { ThemeProvider } from "@sage/ui";
import Script from "next/script";
import { Providers } from "./providers";

const serif = Newsreader({
  subsets: ["latin", "latin-ext"],
  display: "swap",
  axes: ["opsz"],
  variable: "--ff-serif",
});

const sans = Hanken_Grotesk({
  subsets: ["latin", "latin-ext"],
  display: "swap",
  variable: "--ff-sans",
});

export const metadata = {
  title: "Sage",
  description: "Your portfolio, your server, your data.",
  appleWebApp: { capable: true, title: "Sage", statusBarStyle: "black-translucent" as const },
  // `appleWebApp.capable` emits only `mobile-web-app-capable`: Next deprecated
  // the apple-prefixed name in favour of the standard one. iOS Safari did not
  // follow, and still requires `apple-mobile-web-app-capable` to launch a
  // home-screen app without browser chrome. Without this line the icon and the
  // manifest are both correct and the app still opens inside Safari.
  other: { "apple-mobile-web-app-capable": "yes" },
};

/** The manifest carries one static theme colour; this carries two, so an
 *  installed Sage tints the status bar to match the scheme actually in use.
 *  Values are the resolved --background tokens, light and dark.
 *
 *  viewport-fit=cover is what puts `env(safe-area-inset-bottom)` in play — with
 *  the default, iOS letterboxes the page above the home indicator and the inset
 *  the tab bar pads by is always zero. */
export const viewport = {
  viewportFit: "cover" as const,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f3f5f1" },
    { media: "(prefers-color-scheme: dark)", color: "#1b2420" },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${serif.variable} ${sans.variable}`}>
      <body className="h-screen overflow-hidden bg-background font-body text-foreground antialiased">
        {/* The API URL and the default logo key, read from the server's
            environment at run time so one published image serves any address.
            beforeInteractive puts it ahead of every app chunk, so the auth
            client and the first fetch already see it. lib/runtime-config.ts. */}
        <Script src="/runtime-config.js" strategy="beforeInteractive" />
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
          <Providers>{children}</Providers>
        </ThemeProvider>
      </body>
    </html>
  );
}
