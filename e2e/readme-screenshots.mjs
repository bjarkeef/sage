// Takes the README screenshots in docs/assets from a running stack seeded with
// the demo portfolio. Run by .github/workflows/readme-screenshots.yml, which
// builds the stack, seeds it and signs in; see that file for the order.
//
//   node readme-screenshots.mjs <cookie-jar> <output-dir>
//
// The cookie jar is curl's (Netscape format) from the demo sign-in. Every page
// is checked before it is shot: nothing still loading, nothing wider than the
// viewport, no stale-price or demo banner. A page that fails a check fails the
// run instead of producing a screenshot nobody should publish.
/* global document, window -- used inside page callbacks, which run in the browser */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const WEB = process.env.WEB_URL ?? "http://localhost:3000";
const [jarPath, outDir] = process.argv.slice(2);
if (!jarPath || !outDir) {
  console.error("usage: node readme-screenshots.mjs <cookie-jar> <output-dir>");
  process.exit(2);
}

const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 375, height: 812 };

/** The nine shots the README shows, at the sizes it has always used. */
const SHOTS = [
  { file: "shot-overview.png", path: "/", viewport: DESKTOP },
  { file: "shot-dividends-calendar.png", path: "/dividends", viewport: DESKTOP },
  { file: "shot-dividends-analytics.png", path: "/dividends/analytics", viewport: DESKTOP },
  { file: "shot-performance.png", path: "/performance", viewport: DESKTOP },
  { file: "shot-diversification.png", path: "/diversification", viewport: DESKTOP },
  { file: "shot-holdings.png", path: "/holdings", viewport: DESKTOP },
  { file: "shot-asset.png", path: "/asset/O", viewport: DESKTOP },
  { file: "shot-goal.png", path: "/goal", viewport: DESKTOP },
  { file: "shot-overview-mobile.png", path: "/", viewport: PHONE, phone: true },
];

/** curl writes HttpOnly cookies with a `#HttpOnly_` prefix on the domain. */
function readJar(path) {
  return readFileSync(path, "utf8")
    .split("\n")
    .map((line) => line.replace(/^#HttpOnly_/, ""))
    .filter((line) => line && !line.startsWith("#"))
    .map((line) => {
      const [domain, , cookiePath, secure, , name, value] = line.split("\t");
      return { name, value, domain, path: cookiePath, secure: secure === "TRUE", httpOnly: true };
    });
}

const cookies = readJar(jarPath);
if (cookies.length === 0) throw new Error(`no cookies in ${jarPath}: did the sign-in work?`);

const browser = await chromium.launch();
const failures = [];
for (const shot of SHOTS) {
  const context = await browser.newContext({
    viewport: shot.viewport,
    deviceScaleFactor: 1,
    isMobile: !!shot.phone,
    hasTouch: !!shot.phone,
    colorScheme: "dark",
    reducedMotion: "reduce",
  });
  await context.addCookies(cookies);
  const page = await context.newPage();
  await page.goto(WEB + shot.path, { waitUntil: "networkidle" });
  if (new URL(page.url()).pathname.startsWith("/sign-in")) {
    throw new Error("sent to sign-in: the session cookie was not accepted");
  }
  // Skeletons are replaced as queries land; then give charts and logos a beat.
  await page.waitForFunction(() => document.querySelectorAll(".skeleton").length === 0, null, {
    timeout: 30_000,
  });
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1500);

  const problems = await page.evaluate(() => {
    const found = [];
    const root = document.scrollingElement ?? document.documentElement;
    if (root.scrollWidth > window.innerWidth) {
      found.push(`scrolls sideways (${root.scrollWidth}px in ${window.innerWidth}px)`);
    }
    const text = document.body.innerText;
    if (/You.re in the Sage demo/.test(text)) found.push("shows the demo banner");
    // The notices a page shows when its data is incomplete: a shot with one
    // of these documents a hiccup in the run, not the product.
    const notices = [
      /Fetching prices for/,
      /See Settings → System/,
      /Those holdings are still counted, at those prices/,
      /Chart history (for|stops early)/,
      /Exchange rates (have not refreshed|are temporarily unavailable)/,
      /Something went wrong/,
    ];
    for (const notice of notices) {
      if (notice.test(text)) found.push(`shows a notice matching ${notice}`);
    }
    if (document.querySelector('[role="alert"]')) found.push("shows an error alert");
    return found;
  });
  if (problems.length) {
    failures.push(`${shot.path}: ${problems.join("; ")}`);
  } else {
    await page.screenshot({ path: join(outDir, shot.file) });
    console.log(`shot ${shot.file}`);
  }
  await context.close();
}
await browser.close();

if (failures.length) {
  console.error(`not shot:\n  ${failures.join("\n  ")}`);
  process.exit(1);
}
