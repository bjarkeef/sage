import type { MiddlewareHandler } from "hono";
import type { Database } from "../db/client";
import { resolveToken } from "../services/api-tokens";
import type { AppEnv } from "./session";

/** Authenticates a request by `Authorization: Bearer sage_pat_…`. Mounted on
 *  `/mcp` only, so a token reaches the read-only agent tools and nothing else:
 *  every other route still demands a browser session. */
export function tokenMiddleware(db: Database): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const header = c.req.header("authorization") ?? "";
    const match = /^Bearer\s+(\S+)$/i.exec(header);
    const userId = match ? await resolveToken(db, match[1]!) : null;
    if (!userId) {
      c.header("WWW-Authenticate", 'Bearer realm="sage"');
      return c.json({ error: "unauthorized" }, 401);
    }
    c.set("user", { id: userId });
    c.set("session", {});
    await next();
  };
}
