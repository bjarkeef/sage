import { it, expect, beforeAll, afterAll } from "vitest";
import { FakeMarketDataProvider } from "@sage/provider-interface/testing";
import { describeDb, withTestDb, testEnv, type TestDb } from "./testing";
import { createAuth, getUserPortfolio } from "./auth";
import { createApp } from "./app";
import { account } from "./db/schema";

describeDb("auth flow", () => {
  let tdb: TestDb;
  let app: ReturnType<typeof createApp>;

  beforeAll(async () => {
    tdb = await withTestDb();
    const auth = createAuth(tdb.db, testEnv);
    app = createApp(tdb.db, new FakeMarketDataProvider(), auth);
  }, 120_000);
  afterAll(async () => {
    await tdb?.stop();
  });

  it("rejects unauthenticated requests with 401", async () => {
    const res = await app.request("/portfolio");
    expect(res.status).toBe(401);
  });

  it("allows access to /health without auth", async () => {
    const res = await app.request("/health");
    expect(res.status).toBe(200);
  });

  it("sign-up creates a user and a default portfolio", async () => {
    const res = await app.request("/api/auth/sign-up/email", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "Alice",
        email: "alice@example.com",
        password: "strong-password-123",
      }),
    });
    expect(res.status).toBe(200);
    const cookie = res.headers.get("set-cookie");
    expect(cookie).toBeTruthy();

    // Verify portfolio was created for the user
    const body = (await res.json()) as { user: { id: string } };
    const portfolio = await getUserPortfolio(tdb.db, body.user.id);
    expect(portfolio.id).toBeTruthy();
  });

  // better-auth 1.7.3+ keys accounts by (provider_id, account_id) and writes no
  // issuer; migration 0032 drops the column 0028 added. A required column the
  // library never writes would fail the sign-up above, so this pins the shape
  // it does write: one credential row per user, keyed by the user id.
  it("writes a credential account keyed by the user id", async () => {
    const rows = await tdb.db
      .select({
        providerId: account.providerId,
        accountId: account.accountId,
        userId: account.userId,
      })
      .from(account);
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect(row.providerId).toBe("credential");
      expect(row.accountId).toBe(row.userId);
    }
  });

  it("sign-in returns a session cookie", async () => {
    const res = await app.request("/api/auth/sign-in/email", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: "alice@example.com",
        password: "strong-password-123",
      }),
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("set-cookie")).toBeTruthy();
  });

  it("authenticated user can access portfolio", async () => {
    const signIn = await app.request("/api/auth/sign-in/email", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: "alice@example.com",
        password: "strong-password-123",
      }),
    });
    const cookie = signIn.headers.get("set-cookie")!;

    const res = await app.request("/portfolio", {
      headers: { cookie },
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { positions: unknown[] };
    expect(body.positions).toEqual([]);
  });
});
