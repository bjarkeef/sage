import type { Context, MiddlewareHandler } from "hono";
import { getConnInfo } from "@hono/node-server/conninfo";

export interface RateLimitOptions {
  /** Requests allowed per client per window. */
  limit: number;
  windowMs: number;
  /** Read the client from the last X-Forwarded-For entry (TRUST_PROXY). */
  trustProxy: boolean;
  /** Clients tracked at once. Past this the oldest windows are dropped, so a
   *  flood of distinct addresses cannot grow memory without bound. */
  maxClients?: number;
  now?: () => number;
  /** Sweep finished windows on a timer as well (default true). */
  sweep?: boolean;
  /** For tests: reports how many clients are tracked right now. */
  onSize?: (size: () => number) => void;
}

/**
 * The address the request came from. Behind a proxy, the LAST
 * X-Forwarded-For entry: that is the one our own proxy appended, while
 * anything before it is whatever the client chose to send.
 */
export function clientAddress(c: Context, trustProxy: boolean): string {
  if (trustProxy) {
    const forwarded = c.req.header("x-forwarded-for");
    const last = forwarded?.split(",").at(-1)?.trim();
    if (last) return last;
  }
  try {
    return getConnInfo(c).remote.address ?? "unknown";
  } catch {
    // No socket: `app.request()` in tests, or a non-Node runtime.
    return "unknown";
  }
}

/**
 * A fixed-window, in-memory request limit per client address.
 *
 * For the public demo only. Several of its routes take any symbol and ask the
 * market-data provider about it, so without a limit the demo is a free proxy
 * to Yahoo — and Yahoo's answer to abuse is to stop answering this server,
 * which breaks the demo for everyone. Nothing is persisted: counts live in
 * memory and vanish with their window.
 */
export function rateLimit(opts: RateLimitOptions): MiddlewareHandler {
  const now = opts.now ?? Date.now;
  const maxClients = opts.maxClients ?? 10_000;
  const windows = new Map<string, { start: number; count: number }>();

  // An address is personal data, so a finished window is forgotten as soon as
  // it ends, not whenever the map next fills up. Map keeps insertion order and
  // a renewed window is re-inserted, so expired entries are always at the
  // front: dropping them stops at the first live one.
  const forgetExpired = (t: number) => {
    for (const [key, w] of windows) {
      if (t - w.start < opts.windowMs) break;
      windows.delete(key);
    }
  };
  opts.onSize?.(() => windows.size);
  // Also on a timer, so a quiet demo forgets its last visitors too. Every
  // second, not every window: a sweep once a window would let an address
  // outlive its window by almost a whole second window. Each sweep stops at
  // the first live entry, so it costs next to nothing. unref() keeps the timer
  // from holding the process open.
  if (opts.sweep !== false) {
    setInterval(() => forgetExpired(now()), Math.min(opts.windowMs, 1000)).unref();
  }

  return async (c, next) => {
    const t = now();
    forgetExpired(t);
    const key = clientAddress(c, opts.trustProxy);
    let w = windows.get(key);
    if (!w || t - w.start >= opts.windowMs) {
      windows.delete(key);
      w = { start: t, count: 0 };
      windows.set(key, w);
      // Map keeps insertion order, and a renewed window is re-inserted, so
      // the first key is always the stalest.
      while (windows.size > maxClients) {
        const oldest = windows.keys().next().value;
        if (oldest === undefined) break;
        windows.delete(oldest);
      }
    }
    w.count += 1;
    if (w.count > opts.limit) {
      const retryAfter = Math.max(1, Math.ceil((w.start + opts.windowMs - t) / 1000));
      c.header("Retry-After", String(retryAfter));
      return c.json(
        { error: "rate_limited", message: "Too many requests. Try again shortly." },
        429,
      );
    }
    await next();
  };
}
