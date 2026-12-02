import type { MiddlewareHandler } from "hono";
import { DEMO_READ_ONLY } from "./constants";

/**
 * better-auth endpoints the demo answers. An allowlist, because better-auth
 * keeps adding endpoints and almost all of them change the account: one
 * visitor calling change-password, change-email, delete-user or
 * revoke-sessions would lock every other visitor out, and list-sessions would
 * show each visitor everyone else's sessions. Anything not named here — new
 * endpoints, trailing slashes, encoded spellings — is refused.
 */
const AUTH_ALLOWED: ReadonlyArray<readonly [method: string, path: string]> = [
  ["GET", "/api/auth/get-session"],
  ["POST", "/api/auth/sign-out"],
  ["POST", "/api/auth/demo/sign-in"],
];

/** Methods that cannot change anything a visitor would see. The views do
 *  write behind a GET — prices, FX, news caches and dividends reconciled from
 *  the provider — but those writes are the same for every visitor and are
 *  what keeps the demo current. */
const READ_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function refuse() {
  return Response.json(
    {
      error: DEMO_READ_ONLY,
      message: "This is the read-only Sage demo. Run your own Sage to make changes.",
    },
    { status: 403 },
  );
}

/**
 * Makes a demo instance read-only, at the server, where it has to be: every
 * visitor shares one account, and a button hidden in the UI is still a route
 * anyone can call.
 *
 * Mounted ahead of the auth handler and every route.
 */
export function demoGuard(): MiddlewareHandler {
  return async (c, next) => {
    const method = c.req.method.toUpperCase();
    const path = new URL(c.req.url).pathname;

    if (path.startsWith("/api/auth/") || path === "/api/auth") {
      if (method === "OPTIONS") return next();
      const allowed = AUTH_ALLOWED.some(([m, p]) => m === method && p === path);
      return allowed ? next() : refuse();
    }

    if (READ_METHODS.has(method)) return next();
    // The MCP transport speaks JSON-RPC over POST, and every tool on it reads.
    if (method === "POST" && path === "/mcp") return next();
    return refuse();
  };
}
