import { it, expect, beforeAll, afterAll, describe } from "vitest";
import { eq } from "drizzle-orm";
import { Money } from "@sage/core";
import { FakeMarketDataProvider } from "@sage/provider-interface/testing";
import { describeDb, withTestDb, testEnv, signUpTestUser, type TestDb } from "../testing";
import { createApp } from "../app";
import { createAuth, getUserPortfolio } from "../auth";
import { apiToken, instrument, transaction, user } from "../db/schema";
import { MAX_TOKENS_PER_USER } from "../services/api-tokens";

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);

type App = ReturnType<typeof createApp>;

interface TxPage {
  total: number;
  truncated: boolean;
  transactions: { tradeDate: string }[];
}

async function seedUser(tdb: TestDb, app: App, email: string, symbol: string) {
  const cookie = await signUpTestUser(app, email);
  const [u] = await tdb.db.select({ id: user.id }).from(user).where(eq(user.email, email));
  const { id: portfolioId } = await getUserPortfolio(tdb.db, u!.id);
  await tdb.db
    .insert(instrument)
    .values({
      symbol,
      name: `${symbol} Inc`,
      exchange: "NYSE",
      currency: "USD",
      assetType: "stock",
    })
    .onConflictDoNothing();
  await tdb.db.insert(transaction).values([
    {
      portfolioId,
      instrumentSymbol: symbol,
      type: "buy",
      quantity: "10",
      price: "50",
      currency: "USD",
      tradeDate: daysAgo(60),
    },
    {
      portfolioId,
      instrumentSymbol: symbol,
      type: "buy",
      quantity: "5",
      price: "52",
      currency: "USD",
      tradeDate: daysAgo(10),
    },
  ]);
  return { cookie, userId: u!.id };
}

async function createToken(app: App, cookie: string, name = "Claude") {
  const res = await app.request("/api-tokens", {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify({ name }),
  });
  return { res, body: (await res.json()) as { id: string; secret: string; prefix: string } };
}

let rpcId = 0;
async function rpc(app: App, token: string | null, method: string, params: unknown = {}) {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    accept: "application/json, text/event-stream",
  };
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await app.request("/mcp", {
    method: "POST",
    headers,
    body: JSON.stringify({ jsonrpc: "2.0", id: ++rpcId, method, params }),
  });
  return res;
}

async function callTool<T = Record<string, unknown>>(
  app: App,
  token: string,
  name: string,
  args: Record<string, unknown> = {},
) {
  const res = await rpc(app, token, "tools/call", { name, arguments: args });
  expect(res.status).toBe(200);
  const body = (await res.json()) as {
    result: { isError?: boolean; content: { type: string; text: string }[] };
  };
  return {
    isError: body.result.isError ?? false,
    data: JSON.parse(body.result.content[0]!.text) as T,
  };
}

describeDb("agent access: API tokens and /mcp", () => {
  let tdb: TestDb;
  let app: App;
  let owner: { cookie: string; userId: string };
  let other: { cookie: string; userId: string };
  let secret: string;

  beforeAll(async () => {
    tdb = await withTestDb();
    // AAPL is priced so get_holdings can state a weight; MSFT is left unpriced.
    const provider = new FakeMarketDataProvider({
      quotes: {
        AAPL: {
          symbol: "AAPL",
          price: Money.of("200.00", "USD"),
          asOf: new Date(),
          previousClose: null,
        },
      },
    });
    app = createApp(tdb.db, provider, createAuth(tdb.db, testEnv));
    owner = await seedUser(tdb, app, "agent-owner@example.com", "AAPL");
    other = await seedUser(tdb, app, "agent-other@example.com", "MSFT");
    const created = await createToken(app, owner.cookie);
    secret = created.body.secret;
  }, 120_000);

  afterAll(async () => {
    await tdb?.stop();
  });

  describe("/api-tokens", () => {
    it("shows the secret once, stores only its hash, and lists without it", async () => {
      const { res, body } = await createToken(app, owner.cookie, "Laptop");
      expect(res.status).toBe(201);
      expect(body.secret).toMatch(/^sage_pat_[A-Za-z0-9_-]{43}$/);
      expect(body.secret.startsWith(body.prefix)).toBe(true);

      const [row] = await tdb.db.select().from(apiToken).where(eq(apiToken.id, body.id));
      expect(row!.tokenHash).not.toContain(body.secret);
      expect(JSON.stringify(row)).not.toContain(body.secret);

      const list = await app.request("/api-tokens", { headers: { cookie: owner.cookie } });
      const text = await list.text();
      expect(text).toContain("Laptop");
      expect(text).not.toContain(body.secret);
    });

    it("refuses a token without a name", async () => {
      const { res } = await createToken(app, owner.cookie, "   ");
      expect(res.status).toBe(400);
    });

    it("cannot revoke another user's token", async () => {
      const { body } = await createToken(app, other.cookie, "Theirs");
      const res = await app.request(`/api-tokens/${body.id}`, {
        method: "DELETE",
        headers: { cookie: owner.cookie },
      });
      expect(res.status).toBe(404);
      const stillWorks = await rpc(app, body.secret, "tools/list");
      expect(stillWorks.status).toBe(200);
    });

    it("cannot be managed with a token instead of a session", async () => {
      const res = await app.request("/api-tokens", {
        headers: { authorization: `Bearer ${secret}` },
      });
      expect(res.status).toBe(401);
    });

    it("caps how many tokens one user can hold", async () => {
      const capped = await seedUser(tdb, app, "agent-capped@example.com", "KO");
      for (let i = 0; i < MAX_TOKENS_PER_USER; i++) {
        expect((await createToken(app, capped.cookie, `t${i}`)).res.status).toBe(201);
      }
      expect((await createToken(app, capped.cookie, "one too many")).res.status).toBe(409);
    });
  });

  describe("/mcp authentication", () => {
    it("rejects a request with no token", async () => {
      const res = await rpc(app, null, "tools/list");
      expect(res.status).toBe(401);
      expect(res.headers.get("www-authenticate")).toContain("Bearer");
    });

    it("rejects an unknown token", async () => {
      const res = await rpc(app, "sage_pat_not-a-real-token", "tools/list");
      expect(res.status).toBe(401);
    });

    it("rejects a session cookie: agents use tokens", async () => {
      const res = await app.request("/mcp", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
          cookie: owner.cookie,
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
      });
      expect(res.status).toBe(401);
    });

    it("does not open any other route to a token", async () => {
      const res = await app.request("/portfolio", {
        headers: { authorization: `Bearer ${secret}` },
      });
      expect(res.status).toBe(401);
    });

    it("stops working once revoked", async () => {
      const { body } = await createToken(app, owner.cookie, "Short-lived");
      expect((await rpc(app, body.secret, "tools/list")).status).toBe(200);
      const del = await app.request(`/api-tokens/${body.id}`, {
        method: "DELETE",
        headers: { cookie: owner.cookie },
      });
      expect(del.status).toBe(204);
      expect((await rpc(app, body.secret, "tools/list")).status).toBe(401);
    });

    it("records when a token was last used", async () => {
      await rpc(app, secret, "tools/list");
      const list = await app.request("/api-tokens", { headers: { cookie: owner.cookie } });
      const { tokens } = (await list.json()) as {
        tokens: { name: string; lastUsedAt: string | null }[];
      };
      expect(tokens.find((t) => t.name === "Claude")!.lastUsedAt).not.toBeNull();
    });

    it("answers GET with 405, because the endpoint keeps no sessions", async () => {
      const res = await app.request("/mcp", { headers: { authorization: `Bearer ${secret}` } });
      expect(res.status).toBe(405);
    });
  });

  describe("/mcp protocol", () => {
    it("initializes and names itself", async () => {
      const res = await rpc(app, secret, "initialize", {
        protocolVersion: "2025-06-18",
        capabilities: {},
        clientInfo: { name: "test", version: "0" },
      });
      expect(res.status).toBe(200);
      const body = (await res.json()) as {
        result: { serverInfo: { name: string }; instructions: string };
      };
      expect(body.result.serverInfo.name).toBe("sage");
      expect(body.result.instructions).toContain("read-only");
    });

    it("lists only read-only tools", async () => {
      const res = await rpc(app, secret, "tools/list");
      const body = (await res.json()) as {
        result: { tools: { name: string; annotations?: { readOnlyHint?: boolean } }[] };
      };
      const names = body.result.tools.map((t) => t.name).sort();
      expect(names).toEqual([
        "get_diversification",
        "get_dividend_income",
        "get_goal",
        "get_holdings",
        "get_performance",
        "list_dividend_payments",
        "list_transactions",
      ]);
      for (const tool of body.result.tools) expect(tool.annotations?.readOnlyHint).toBe(true);
    });

    it("get_holdings returns the token owner's book and nobody else's", async () => {
      const { isError, data } = await callTool<{
        positions: { symbol: string; weight: number | null }[];
      }>(app, secret, "get_holdings");
      expect(isError).toBe(false);
      const symbols = data.positions.map((p) => p.symbol);
      expect(symbols).toEqual(["AAPL"]);
      // One priced position is the whole book.
      expect(data.positions[0]!.weight).toBe(1);
      expect(JSON.stringify(data)).not.toContain("MSFT");
    });

    it("list_transactions filters and returns newest first", async () => {
      const { data } = await callTool<TxPage>(app, secret, "list_transactions", { symbol: "aapl" });
      expect(data.total).toBe(2);
      expect(data.transactions[0]!.tradeDate).toBe(daysAgo(10));
      expect(data.transactions[1]!.tradeDate).toBe(daysAgo(60));

      const limited = await callTool<TxPage>(app, secret, "list_transactions", { limit: 1 });
      expect(limited.data.transactions).toHaveLength(1);
      expect(limited.data.truncated).toBe(true);

      const none = await callTool<TxPage>(app, secret, "list_transactions", { type: "sell" });
      expect(none.data.total).toBe(0);
    });

    it("answers every summary tool without error on a small book", async () => {
      for (const name of [
        "get_dividend_income",
        "list_dividend_payments",
        "get_performance",
        "get_diversification",
        "get_goal",
      ]) {
        const { isError, data } = await callTool(app, secret, name);
        expect({ name, isError }).toEqual({ name, isError: false });
        expect(data).toBeTypeOf("object");
      }
    });

    it("get_performance leaves the daily series out", async () => {
      const { data } = await callTool<{ benchmarks: object[] }>(app, secret, "get_performance", {
        range: "3M",
      });
      expect(data).not.toHaveProperty("indexSeries");
      for (const b of data.benchmarks) expect(b).not.toHaveProperty("points");
    });

    it("rejects a malformed argument as a tool error, not a crash", async () => {
      const res = await rpc(app, secret, "tools/call", {
        name: "list_dividend_payments",
        arguments: { from: "last tuesday" },
      });
      expect(res.status).toBe(200);
      const body = (await res.json()) as { result?: { isError?: boolean }; error?: unknown };
      expect(body.error ?? body.result?.isError).toBeTruthy();
    });
  });
});
