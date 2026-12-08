/**
 * Browser-facing settings read when the server starts, not when it was built.
 *
 * Next inlines every `process.env.NEXT_PUBLIC_*` into the bundle at build time.
 * For an image built by its operator that was merely a trap (change the API URL,
 * forget to rebuild, every request fails against the old one). For a published
 * image it is fatal: the image is built once, in CI, and has to run at whatever
 * address each self-hoster gives it. So the two values the browser needs travel
 * at run time instead:
 *
 * - the server reads them from its own environment on each request
 *   (`readServerConfig`, through a variable key so the bundler cannot inline
 *   them), and serves them as `/runtime-config.js`;
 * - the root layout loads that script before any app code runs, which puts them
 *   on `window.__SAGE_CONFIG__`;
 * - `runtimeConfig()` returns whichever of the two applies, so a client
 *   component renders the same thing on the server as in the browser.
 *
 * The variable names stay `NEXT_PUBLIC_*` so an existing `.env` keeps working;
 * what changed is only when they are read. The literal `process.env.NEXT_PUBLIC_*`
 * reads below are a last fallback for code running outside a Next server — unit
 * tests, which stub them — and are empty in a published image.
 */

export interface RuntimeConfig {
  /** Where the browser sends API requests: the API's public origin. */
  apiUrl: string;
  /** Operator's default logo.dev publishable key. Never turns logos on by
   *  itself; see components/company-logo.tsx. */
  logoDevToken: string | null;
}

declare global {
  interface Window {
    __SAGE_CONFIG__?: Partial<RuntimeConfig>;
  }
}

export const DEFAULT_API_URL = "http://localhost:3001";

/** Keys read at run time. Held in a table so no read is spelled
 *  `process.env.NEXT_PUBLIC_…`, the exact form Next replaces at build time. */
const KEYS = {
  apiUrl: "NEXT_PUBLIC_SAGE_API_URL",
  logoDevToken: "NEXT_PUBLIC_LOGO_DEV_TOKEN",
} as const;

/** A trailing slash would produce `//portfolio`, which Hono does not route. */
function normaliseUrl(url: string): string {
  return url.replace(/\/+$/, "");
}

/** Server side: the process environment as it is now. */
export function readServerConfig(
  env: Record<string, string | undefined> = process.env,
): RuntimeConfig {
  return {
    apiUrl: normaliseUrl(env[KEYS.apiUrl] || buildTimeApiUrl() || DEFAULT_API_URL),
    logoDevToken: env[KEYS.logoDevToken] || buildTimeLogoDevToken() || null,
  };
}

function buildTimeApiUrl(): string | undefined {
  return process.env.NEXT_PUBLIC_SAGE_API_URL;
}

function buildTimeLogoDevToken(): string | undefined {
  return process.env.NEXT_PUBLIC_LOGO_DEV_TOKEN;
}

/** The config for wherever this code is running. */
export function runtimeConfig(): RuntimeConfig {
  if (typeof window === "undefined") return readServerConfig();
  const injected = window.__SAGE_CONFIG__ ?? {};
  return {
    apiUrl: normaliseUrl(injected.apiUrl || buildTimeApiUrl() || DEFAULT_API_URL),
    logoDevToken: injected.logoDevToken || buildTimeLogoDevToken() || null,
  };
}

/** The body of `/runtime-config.js`. JSON is a JavaScript expression, and
 *  escaping `<` keeps a hostile value from closing a script element if this is
 *  ever inlined rather than served as a file. */
export function runtimeConfigScript(config: RuntimeConfig): string {
  const json = JSON.stringify(config).replace(/</g, "\\u003c");
  return `window.__SAGE_CONFIG__=${json};\n`;
}
