import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthEndpoint } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { DEMO_EMAIL } from "./constants";

/**
 * `POST /api/auth/demo/sign-in`: a session for the demo account, with no
 * password.
 *
 * The demo account is shared by every visitor, so a password would have to be
 * published, and a published password is one more thing that can change the
 * account. This endpoint issues the session through better-auth's own adapter
 * and cookie code, exactly as a password sign-in would, so the cookie carries
 * the same name, signature, domain and lifetime. The anonymous plugin that
 * ships with better-auth signs in the same way.
 *
 * Registered only when DEMO_MODE is on (see `createAuth`).
 */
export function demoSignIn(): BetterAuthPlugin {
  return {
    id: "sage-demo",
    endpoints: {
      demoSignIn: createAuthEndpoint("/demo/sign-in", { method: "POST" }, async (ctx) => {
        const found = await ctx.context.internalAdapter.findUserByEmail(DEMO_EMAIL);
        if (!found) {
          throw new APIError("SERVICE_UNAVAILABLE", {
            message: "The demo portfolio has not been set up yet. Run `sage demo reset`.",
          });
        }
        // A browser-session cookie ("don't remember me") whose server-side
        // session lasts a day at most, with no address or browser stored
        // against it: the demo has no reason to know who a visitor is.
        const session = await ctx.context.internalAdapter.createSession(found.user.id, true, {
          ipAddress: "",
          userAgent: "",
        });
        if (!session) {
          throw new APIError("INTERNAL_SERVER_ERROR", { message: "Could not start a session." });
        }
        await setSessionCookie(ctx, { session, user: found.user }, true);
        return ctx.json({ ok: true });
      }),
    },
  };
}
