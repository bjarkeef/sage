import { z } from "zod";

/** The literal values shipped in `.env.example` and `apps/api/.env.example`.
 *  Kept in sync with those files by `env.test.ts`, which reads them from disk —
 *  a drifting copy here would silently stop guarding anything. */
const PLACEHOLDER_SECRETS = new Set([
  "generate-a-random-64-char-hex-string",
  "replace-with-at-least-32-random-characters",
]);

const EnvSchema = z
  .object({
    DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
    MARKET_DATA_PROVIDER: z.enum(["yahoo", "eodhd", "twelvedata"]).default("yahoo"),
    /**
     * Fills in sector, country, industry and the real company name.
     *
     * Defaults to `yahoo` because defaulting to `none` shipped a broken
     * Diversification page: sector, country and region resolved to `Unknown`
     * for every holding on a stock install, which is three of that page's five
     * dimensions. `yahoo` needs no key and is already the default price
     * provider, so this sends the same symbols to the same host that a stock
     * install is contacting anyway — no new disclosure. Set `none` to stop
     * profile lookups entirely and accept the `Unknown` buckets.
     */
    ENRICHMENT_PROVIDER: z.enum(["yahoo", "none"]).optional(),
    /**
     * Set false to never contact Yahoo at all: no prices, no fallback, no
     * profiles, no news, no analyst ratings, and so no automatic acceptance of
     * Yahoo's EU consent form either. For an operator with a licensed key who
     * wants nothing Yahoo-sourced in their instance (docs/MARKET-DATA.md,
     * "Running without Yahoo").
     *
     * Requires MARKET_DATA_PROVIDER to be eodhd or twelvedata. Symbols that
     * provider cannot serve stay unpriced instead of falling back; News and
     * analyst ratings, which only Yahoo supplies, are switched off; and
     * ENRICHMENT_PROVIDER defaults to `none`.
     */
    //
    // Case-insensitive, unlike the older switches: this one is read by
    // operators copying a value from a legal or compliance note, where
    // `FALSE` refusing to boot is friction with no upside.
    YAHOO_ENABLED: z.preprocess(
      (v) => (typeof v === "string" ? v.trim().toLowerCase() : v),
      z
        .enum(["true", "false", "1", "0"])
        .default("true")
        .transform((v) => v === "true" || v === "1"),
    ),
    EODHD_API_TOKEN: z.string().optional(),
    TWELVEDATA_API_KEY: z.string().optional(),
    /**
     * The Twelve Data plan's per-minute credit allowance. Requests beyond it
     * are never sent; they fall straight to Yahoo. Default 8 is the free plan's
     * — set it to the plan you pay for (Grow 55, Pro 610, Venture 610).
     */
    TWELVEDATA_CREDITS_PER_MINUTE: z.coerce.number().int().positive().default(8),
    BETTER_AUTH_SECRET: z.string().min(32, "BETTER_AUTH_SECRET must be at least 32 characters"),
    AUTH_BASE_URL: z.string().url().default("http://localhost:3001"),
    WEB_ORIGIN: z.string().default("http://localhost:3000"),
    /**
     * When false, email/password registration is disabled (existing users can
     * still sign in). Self-host: create your account, then set ALLOW_SIGNUP=false.
     * Leave it true only on an instance meant to take new accounts, and read
     * docs/MARKET-DATA.md ("Licensing") before opening one to other people.
     */
    ALLOW_SIGNUP: z
      .enum(["true", "false", "1", "0"])
      .default("true")
      .transform((v) => v === "true" || v === "1"),
    /**
     * Runs this instance as the public read-only demo (docs/DEPLOYMENT.md,
     * "Running a public demo"). Every visitor shares one seeded account, so the
     * server refuses every write and every account-changing auth endpoint, and
     * a one-click demo sign-in replaces the password form. Requires
     * ALLOW_SIGNUP=false: a demo that also accepted sign-ups would be an open,
     * anonymous multi-user instance.
     */
    DEMO_MODE: z
      .enum(["true", "false", "1", "0"])
      .default("false")
      .transform((v) => v === "true" || v === "1"),
    /**
     * A fixed read-only MCP token for the demo account, published so visitors
     * can point an agent at the demo. Only read by `sage demo reset`, which
     * stores its hash; never used outside demo mode.
     */
    DEMO_MCP_TOKEN: z.string().optional(),
    /**
     * Who runs this demo, named in its privacy notice, e.g. "Example ApS,
     * privacy@example.com". A public demo processes visitors' addresses (for
     * rate limiting) and sets cookies, so visitors are owed the name of whoever
     * does that. Shown only in demo mode.
     */
    DEMO_OPERATOR: z.string().trim().min(1).max(200).optional(),
    /**
     * Share the session cookie across subdomains, e.g. `sage.example.com` when
     * the web app is `sage.example.com` and the API `api.sage.example.com`.
     * The web app reads the session cookie on its own host, so with the API on
     * a different host than the web app this is required; with both on one
     * host (any ports) leave it unset.
     */
    AUTH_COOKIE_DOMAIN: z.string().optional(),
    /**
     * Read the client address from the last `X-Forwarded-For` entry, which a
     * reverse proxy in front of the API appends. Only set this behind such a
     * proxy: without one, the header is whatever the client chose to send.
     * Used by the demo's rate limit.
     */
    TRUST_PROXY: z
      .enum(["true", "false", "1", "0"])
      .default("false")
      .transform((v) => v === "true" || v === "1"),
    PORT: z.coerce.number().int().positive().default(3001),
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  })
  .superRefine((data, ctx) => {
    // The secrets we ship in .env.example are long enough to satisfy the length
    // rule above, so `cp .env.example .env` produces a bootable dev setup — that
    // is the point of the quick start. It also means a self-hoster who never
    // read the security checklist would run production on a session secret
    // published in this repo, which anyone could use to forge a session.
    //
    // Refused in production only: dev keeps its one-command start, and the
    // self-host image sets NODE_ENV=production, so the guard lands exactly
    // where the risk is.
    if (data.NODE_ENV === "production" && PLACEHOLDER_SECRETS.has(data.BETTER_AUTH_SECRET)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["BETTER_AUTH_SECRET"],
        message:
          "BETTER_AUTH_SECRET is still the example value from .env.example. " +
          "It is public, so anyone could forge a session. Generate one with " +
          "`openssl rand -hex 32`.",
      });
    }
    if (data.DEMO_MODE && data.ALLOW_SIGNUP) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["ALLOW_SIGNUP"],
        message:
          "DEMO_MODE requires ALLOW_SIGNUP=false. The demo is one shared, read-only " +
          "account; open sign-up would let anyone create accounts on it.",
      });
    }
    if (data.DEMO_MCP_TOKEN !== undefined) {
      if (!data.DEMO_MODE) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["DEMO_MCP_TOKEN"],
          message: "DEMO_MCP_TOKEN is only used in DEMO_MODE; unset it or set DEMO_MODE=true.",
        });
      } else if (!/^sage_pat_[A-Za-z0-9_-]{32,}$/.test(data.DEMO_MCP_TOKEN)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["DEMO_MCP_TOKEN"],
          message:
            "DEMO_MCP_TOKEN must look like a Sage token: sage_pat_ followed by at least " +
            "32 URL-safe characters (`echo sage_pat_$(openssl rand -hex 24)`).",
        });
      }
    }
    if (data.MARKET_DATA_PROVIDER === "eodhd" && !data.EODHD_API_TOKEN) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["EODHD_API_TOKEN"],
        message: "EODHD_API_TOKEN is required when MARKET_DATA_PROVIDER is 'eodhd'",
      });
    }
    if (data.MARKET_DATA_PROVIDER === "twelvedata" && !data.TWELVEDATA_API_KEY) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["TWELVEDATA_API_KEY"],
        message: "TWELVEDATA_API_KEY is required when MARKET_DATA_PROVIDER is 'twelvedata'",
      });
    }
    if (!data.YAHOO_ENABLED && data.MARKET_DATA_PROVIDER === "yahoo") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["MARKET_DATA_PROVIDER"],
        message:
          "YAHOO_ENABLED=false needs another price source: set MARKET_DATA_PROVIDER " +
          "to 'eodhd' or 'twelvedata' (it defaults to 'yahoo').",
      });
    }
    if (!data.YAHOO_ENABLED && data.ENRICHMENT_PROVIDER === "yahoo") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["ENRICHMENT_PROVIDER"],
        message:
          "ENRICHMENT_PROVIDER=yahoo contradicts YAHOO_ENABLED=false. Unset it, or set it to 'none'.",
      });
    }
  })
  // Resolved after validation so the check above can tell an explicit
  // `ENRICHMENT_PROVIDER=yahoo` (a contradiction) from an unset one (which
  // follows YAHOO_ENABLED).
  .transform((data) => ({
    ...data,
    ENRICHMENT_PROVIDER: data.ENRICHMENT_PROVIDER ?? (data.YAHOO_ENABLED ? "yahoo" : "none"),
  }));

/** Validated environment configuration for the API. */
export type Env = z.infer<typeof EnvSchema>;

/**
 * A variable set to nothing (`PORT=` in a .env, or `PORT: ${PORT}` in a compose
 * file with nothing exported) means "not set", never "set to empty". Validated
 * as-is, "" is a port of 0, an unknown provider or an empty CORS origin: a boot
 * failure, or a quietly broken app, over a line the self-hoster meant to leave
 * alone. Dropping blanks gives every optional setting its default and leaves a
 * required one reported as missing.
 */
function withoutBlanks(source: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  return Object.fromEntries(
    Object.entries(source).filter(([, value]) => value === undefined || value.trim() !== ""),
  );
}

/**
 * Zod 4's stock messages read worse in a startup log than zod 3's did: a
 * missing variable became "Invalid input: expected string, received undefined"
 * and a bad enum value stopped naming the value. Restore both.
 */
function describeIssue(issue: z.core.$ZodIssue): string {
  if (issue.code === "invalid_type" && issue.input === undefined) return "Required";
  if (issue.code === "invalid_value") {
    const allowed = issue.values.map((v) => `'${String(v)}'`).join(" | ");
    return `Invalid value '${String(issue.input)}'. Expected ${allowed}`;
  }
  return issue.message;
}

/** Validate a set of environment variables, returning typed config.
 *  Throws an aggregated, readable error if validation fails. Defaults to
 *  `process.env`; pass an explicit source in tests. */
export function parseEnv(source: NodeJS.ProcessEnv = process.env): Env {
  // `reportInput` puts each rejected value on its issue, so an enum can name
  // what it refused. Only `describeIssue` reads it, and only for enum misses:
  // a too-short BETTER_AUTH_SECRET must never be echoed into a startup log.
  const result = EnvSchema.safeParse(withoutBlanks(source), { reportInput: true });
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `  - ${i.path.join(".") || "(root)"}: ${describeIssue(i)}`)
      .join("\n");
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  return result.data;
}
