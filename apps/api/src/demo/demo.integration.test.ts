import { it, expect, beforeAll, afterAll, describe } from "vitest";
import { count, eq } from "drizzle-orm";
import { describeDb, withTestDb, testEnv, type TestDb } from "../testing";
import { createApp, DEMO_LIMITS } from "../app";
import { createAuth } from "../auth";
import { apiToken, assetProfile, portfolio, session, transaction, user } from "../db/schema";
import { DEMO_EMAIL, DEMO_NAME, DEMO_READ_ONLY } from "./constants";
import { DEMO_HOLDINGS, deleteDemoAccount, resetDemo } from "./seed";
import { demoFakeProvider, fixedFx } from "./fixtures";

const today = new Date("2026-12-02T10:00:00Z");
const MCP_TOKEN = "sage_pat_demo-token-for-tests-0123456789abcdef";
const demoEnv = { ...testEnv, DEMO_MODE: true, ALLOW_SIGNUP: false };

type App = ReturnType<typeof createApp>;

/** Every write route the app mounts, with the method it answers. A route
 *  added later without a test here is still refused — the guard is by method,
 *  not by this list — but the list is what proves it for the ones we know. */
const WRITES: ReadonlyArray<readonly [string, string]> = [
  ["POST", "/transactions"],
  ["PATCH", "/transactions/00000000-0000-0000-0000-000000000000"],
  ["DELETE", "/transactions/00000000-0000-0000-0000-000000000000"],
  ["DELETE", "/portfolio/positions/KO"],
  ["DELETE", "/portfolio/all"],
  ["POST", "/import/csv/preview"],
  ["POST", "/import/csv/inspect"],
  ["POST", "/import/csv/commit"],
  ["POST", "/import/snowball/preview"],
  ["POST", "/import/snowball/commit"],
  ["PUT", "/goal"],
  ["DELETE", "/goal"],
  ["PUT", "/categories"],
  ["POST", "/custom-holdings"],
  ["PUT", "/custom-holdings/SAVINGS"],
  ["POST", "/custom-holdings/SAVINGS/prices"],
  ["DELETE", "/custom-holdings/SAVINGS/prices/2024-01-01"],
  ["PATCH", "/user/settings"],
  ["POST", "/dividends/sync"],
  ["POST", "/api-tokens"],
  ["DELETE", "/api-tokens/00000000-0000-0000-0000-000000000000"],
  ["DELETE", "/mcp"],
];

/** better-auth endpoints that would let one visitor change or read the shared
 *  account for everyone, plus spellings that try to slip past the allowlist. */
const AUTH_REFUSED: ReadonlyArray<readonly [string, string]> = [
  ["POST", "/api/auth/sign-up/email"],
  ["POST", "/api/auth/sign-in/email"],
  ["POST", "/api/auth/change-password"],
  ["POST", "/api/auth/change-email"],
  ["POST", "/api/auth/update-user"],
  ["POST", "/api/auth/delete-user"],
  ["POST", "/api/auth/revoke-session"],
  ["POST", "/api/auth/revoke-sessions"],
  ["POST", "/api/auth/revoke-other-sessions"],
  ["GET", "/api/auth/list-sessions"],
  ["GET", "/api/auth/list-accounts"],
  ["POST", "/api/auth/request-password-reset"],
  ["POST", "/api/auth/reset-password"],
  ["POST", "/api/auth/set-password"],
  ["GET", "/api/auth/get-session/"],
  ["POST", "/api/auth/sign-out/"],
  ["POST", "/api/auth/demo/%73ign-in"],
  ["GET", "/api/auth/demo/sign-in"],
];

function demoApp(tdb: TestDb): App {
  const auth = createAuth(tdb.db, demoEnv);
  return createApp(tdb.db, demoFakeProvider(today), auth, undefined, fixedFx(), undefined, {
    allowSignup: false,
    demoMode: true,
    demoOperator: "Example ApS",
    trustProxy: true,
  });
}

/** Each request from its own address, so the rate limit stays out of tests
 *  that are not about it. */
let ip = 0;
const nextIp = () => `10.0.${Math.floor(++ip / 250)}.${ip % 250}`;

async function enter(app: App): Promise<string> {
  const res = await app.request("/api/auth/demo/sign-in", {
    method: "POST",
    headers: { "x-forwarded-for": nextIp(), origin: "http://localhost:3000" },
  });
  expect(res.status).toBe(200);
  const cookie = res.headers.get("set-cookie");
  if (!cookie) throw new Error("no cookie from demo sign-in");
  // Only the name=value pairs go back in a Cookie header.
  return cookie
    .split(/,(?=\s*[\w.-]+=)/)
    .map((c) => c.split(";")[0]!.trim())
    .join("; ");
}

describeDb("demo mode", () => {
  let tdb: TestDb;
  let app: App;

  beforeAll(async () => {
    tdb = await withTestDb();
    app = demoApp(tdb);
  });
  afterAll(async () => {
    await tdb.stop();
  });

  it("says it is a demo in the public config", async () => {
    const res = await app.request("/public-config", { headers: { "x-forwarded-for": nextIp() } });
    expect(await res.json()).toMatchObject({
      demo: true,
      allowSignup: false,
      demoOperator: "Example ApS",
    });
  });

  it("answers the demo sign-in with 503 until the demo is seeded", async () => {
    const res = await app.request("/api/auth/demo/sign-in", {
      method: "POST",
      headers: { "x-forwarded-for": nextIp(), origin: "http://localhost:3000" },
    });
    expect(res.status).toBe(503);
  });

  describe("once seeded", () => {
    let cookie: string;
    // Counted straight after the seed: a visitor's page load posts any savings
    // interest due by the real clock, which runs past the fixed `today` here.
    let seededTrades: number;

    beforeAll(async () => {
      await resetDemo({
        db: tdb.db,
        auth: createAuth(tdb.db, demoEnv),
        provider: demoFakeProvider(today),
        fx: fixedFx(),
        mcpToken: MCP_TOKEN,
        today,
      });
      const [seeded] = await tdb.db.select({ n: count() }).from(transaction);
      seededTrades = seeded!.n;
      cookie = await enter(app);
    }, 120_000);

    it("signs a visitor in as the demo user, storing no address or browser", async () => {
      const res = await app.request("/api/auth/get-session", {
        headers: { cookie, "x-forwarded-for": nextIp(), "user-agent": "test-browser/1.0" },
      });
      const body = (await res.json()) as { user: { email: string; name: string } };
      expect(body.user).toMatchObject({ email: DEMO_EMAIL, name: DEMO_NAME });

      const rows = await tdb.db.select().from(session);
      expect(rows.length).toBeGreaterThan(0);
      for (const r of rows) {
        expect(r.ipAddress ?? "").toBe("");
        expect(r.userAgent ?? "").toBe("");
      }
    });

    it("fetches every holding's profile, so Diversification is filled for the first visitor", async () => {
      const rows = await tdb.db
        .select({ symbol: assetProfile.symbol, sector: assetProfile.sector })
        .from(assetProfile);
      for (const h of DEMO_HOLDINGS) {
        expect(rows.find((r) => r.symbol === h.symbol)?.sector, h.symbol).toBe("Test sector");
      }
    });

    it("serves the pages", async () => {
      for (const path of [
        "/portfolio",
        "/dashboard",
        "/dividends/income",
        "/goal",
        "/export/transactions.csv",
      ]) {
        const res = await app.request(path, { headers: { cookie, "x-forwarded-for": nextIp() } });
        expect(res.status, path).toBeLessThan(400);
      }
    });

    it.each(WRITES)("refuses %s %s", async (method, path) => {
      const res = await app.request(path, {
        method,
        headers: { cookie, "content-type": "application/json", "x-forwarded-for": nextIp() },
        body: method === "DELETE" ? undefined : "{}",
      });
      expect(res.status).toBe(403);
      expect(await res.json()).toMatchObject({ error: DEMO_READ_ONLY });
    });

    it.each(AUTH_REFUSED)("refuses better-auth %s %s", async (method, path) => {
      const res = await app.request(path, {
        method,
        headers: {
          cookie,
          "content-type": "application/json",
          origin: "http://localhost:3000",
          "x-forwarded-for": nextIp(),
        },
        body: method === "GET" ? undefined : JSON.stringify({ password: "x", newPassword: "y" }),
      });
      expect(res.status).toBe(403);
    });

    it("left the account untouched after all of that", async () => {
      const [u] = await tdb.db.select().from(user).where(eq(user.email, DEMO_EMAIL));
      expect(u?.name).toBe(DEMO_NAME);
      const [n] = await tdb.db.select({ n: count() }).from(transaction);
      expect(n!.n).toBeGreaterThan(DEMO_HOLDINGS.length);
      const tokens = await tdb.db.select().from(apiToken);
      expect(tokens).toHaveLength(1);
    });

    it("answers MCP with the published token, read-only", async () => {
      const res = await app.request("/mcp", {
        method: "POST",
        headers: {
          authorization: `Bearer ${MCP_TOKEN}`,
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
          "x-forwarded-for": nextIp(),
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: { name: "get_holdings", arguments: {} },
        }),
      });
      expect(res.status).toBe(200);
      expect(await res.text()).toContain("VWRL.AS");
    });

    it("signs out without touching anyone else's session", async () => {
      const other = await enter(app);
      const out = await app.request("/api/auth/sign-out", {
        method: "POST",
        headers: { cookie: other, origin: "http://localhost:3000", "x-forwarded-for": nextIp() },
      });
      expect(out.status).toBe(200);
      const still = await app.request("/portfolio", {
        headers: { cookie, "x-forwarded-for": nextIp() },
      });
      expect(still.status).toBe(200);
    });

    it("answers news and analyst ratings with nothing", async () => {
      const get = (path: string) =>
        app.request(path, { headers: { cookie, "x-forwarded-for": nextIp() } });
      for (const [path, empty] of [
        ["/news", []],
        ["/asset/KO/news", []],
        ["/asset/KO/ratings", null],
      ] as const) {
        const res = await get(path);
        expect(res.status, path).toBe(200);
        expect(await res.json(), path).toEqual(empty);
      }
    });

    it("rate-limits symbol lookups per client", async () => {
      const addr = nextIp();
      let last = 0;
      for (let i = 0; i <= DEMO_LIMITS.lookups; i++) {
        last = (
          await app.request("/instruments/search?q=KO", {
            headers: { cookie, "x-forwarded-for": addr },
          })
        ).status;
      }
      expect(last).toBe(429);
      const other = await app.request("/instruments/search?q=KO", {
        headers: { cookie, "x-forwarded-for": nextIp() },
      });
      expect(other.status).toBe(200);
    });

    it("rebuilds the same book on a second reset, and signs everyone out", async () => {
      const result = await resetDemo({
        db: tdb.db,
        auth: createAuth(tdb.db, demoEnv),
        provider: demoFakeProvider(today),
        fx: fixedFx(),
        mcpToken: MCP_TOKEN,
        today,
      });
      expect(result.firstTrade.startsWith("2022-01")).toBe(true);
      const after = await tdb.db.select({ n: count() }).from(transaction);
      expect(after[0]!.n).toBe(seededTrades);
      const users = await tdb.db.select().from(user).where(eq(user.email, DEMO_EMAIL));
      expect(users).toHaveLength(1);
      const stale = await app.request("/portfolio", {
        headers: { cookie, "x-forwarded-for": nextIp() },
      });
      expect(stale.status).toBe(401);
    }, 120_000);

    it("deletes the account and everything it owns", async () => {
      expect(await deleteDemoAccount(tdb.db)).toBe(true);
      expect(await tdb.db.select().from(user)).toHaveLength(0);
      expect(await tdb.db.select().from(portfolio)).toHaveLength(0);
      expect(await tdb.db.select().from(transaction)).toHaveLength(0);
      expect(await deleteDemoAccount(tdb.db)).toBe(false);
    });
  });
});

describeDb("outside demo mode", () => {
  let tdb: TestDb;
  beforeAll(async () => {
    tdb = await withTestDb();
  });
  afterAll(async () => {
    await tdb.stop();
  });

  it("has no demo sign-in and no demo flag", async () => {
    const app = createApp(
      tdb.db,
      demoFakeProvider(today),
      createAuth(tdb.db, testEnv),
      undefined,
      fixedFx(),
    );
    const res = await app.request("/api/auth/demo/sign-in", {
      method: "POST",
      headers: { origin: "http://localhost:3000" },
    });
    expect(res.status).toBe(404);
    const config = await app.request("/public-config");
    const body = (await config.json()) as Record<string, unknown>;
    expect(body).toMatchObject({ demo: false });
    expect(body).not.toHaveProperty("demoOperator");
  });
});
