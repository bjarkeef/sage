import { describe, it, expect, vi } from "vitest";
import { Hono } from "hono";
import { rateLimit } from "./rate-limit";

function appWith(opts: Parameters<typeof rateLimit>[0]) {
  const app = new Hono();
  app.use("*", rateLimit(opts));
  app.get("/", (c) => c.text("ok"));
  return app;
}

const from = (ip: string, chain = ip) => ({ headers: { "x-forwarded-for": chain } });

describe("rateLimit", () => {
  it("allows the limit, then answers 429 with Retry-After until the window ends", async () => {
    let t = 0;
    const app = appWith({ limit: 2, windowMs: 60_000, trustProxy: true, now: () => t });
    expect((await app.request("/", from("1.1.1.1"))).status).toBe(200);
    expect((await app.request("/", from("1.1.1.1"))).status).toBe(200);
    const limited = await app.request("/", from("1.1.1.1"));
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toBe("60");
    t = 60_000;
    expect((await app.request("/", from("1.1.1.1"))).status).toBe(200);
  });

  it("forgets an address once its window ends", async () => {
    let t = 0;
    let size = () => -1;
    const app = appWith({
      limit: 5,
      windowMs: 60_000,
      trustProxy: true,
      now: () => t,
      sweep: false,
      onSize: (s) => (size = s),
    });
    await app.request("/", from("1.1.1.1"));
    t = 30_000;
    await app.request("/", from("2.2.2.2"));
    expect(size()).toBe(2);
    t = 61_000;
    await app.request("/", from("3.3.3.3"));
    // 1.1.1.1's window has ended; 2.2.2.2's has not.
    expect(size()).toBe(2);
    t = 200_000;
    await app.request("/", from("3.3.3.3"));
    expect(size()).toBe(1);
  });

  it("forgets an address within about a second of its window ending, even with no traffic", async () => {
    vi.useFakeTimers();
    try {
      let size = () => -1;
      const app = appWith({
        limit: 5,
        windowMs: 60_000,
        trustProxy: true,
        onSize: (s) => (size = s),
      });
      await app.request("/", from("1.1.1.1"));
      vi.advanceTimersByTime(59_000);
      expect(size()).toBe(1);
      vi.advanceTimersByTime(2_000);
      expect(size()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("counts each client separately", async () => {
    const app = appWith({ limit: 1, windowMs: 60_000, trustProxy: true, now: () => 0 });
    expect((await app.request("/", from("1.1.1.1"))).status).toBe(200);
    expect((await app.request("/", from("2.2.2.2"))).status).toBe(200);
    expect((await app.request("/", from("1.1.1.1"))).status).toBe(429);
  });

  it("keys on the address the proxy appended, not one the client made up", async () => {
    const app = appWith({ limit: 1, windowMs: 60_000, trustProxy: true, now: () => 0 });
    expect((await app.request("/", from("x", "9.9.9.9, 1.1.1.1"))).status).toBe(200);
    // A different spoofed first entry from the same real client is still limited.
    expect((await app.request("/", from("x", "8.8.8.8, 1.1.1.1"))).status).toBe(429);
  });

  it("ignores X-Forwarded-For unless told the proxy is trusted", async () => {
    const app = appWith({ limit: 1, windowMs: 60_000, trustProxy: false, now: () => 0 });
    expect((await app.request("/", from("1.1.1.1"))).status).toBe(200);
    // Rotating the header does not buy a fresh allowance.
    expect((await app.request("/", from("2.2.2.2"))).status).toBe(429);
  });

  it("forgets the stalest clients past maxClients instead of growing", async () => {
    const app = appWith({
      limit: 1,
      windowMs: 60_000,
      trustProxy: true,
      maxClients: 2,
      now: () => 0,
    });
    await app.request("/", from("1.1.1.1"));
    await app.request("/", from("2.2.2.2"));
    await app.request("/", from("3.3.3.3")); // evicts 1.1.1.1
    expect((await app.request("/", from("1.1.1.1"))).status).toBe(200);
    expect((await app.request("/", from("3.3.3.3"))).status).toBe(429);
  });
});
