import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { eq } from "drizzle-orm";
import type { Database } from "./db/client";
import type { Env } from "./env";
import { portfolio } from "./db/schema";
import { demoSignIn } from "./demo/auth-plugin";

export function createAuth(db: Database, env: Env) {
  const origins = env.WEB_ORIGIN.split(",")
    .map((o) => o.trim())
    .filter(Boolean);

  return betterAuth({
    baseURL: env.AUTH_BASE_URL,
    secret: env.BETTER_AUTH_SECRET,
    database: drizzleAdapter(db, { provider: "pg" }),
    emailAndPassword: {
      enabled: true,
      // Self-host single-user: set ALLOW_SIGNUP=false after creating the owner.
      // Hosted multi-tenant wrapper: leave ALLOW_SIGNUP=true.
      disableSignUp: !env.ALLOW_SIGNUP,
    },
    trustedOrigins: origins,
    advanced: {
      // The web app reads the session cookie on its own host (Next middleware
      // and server-side fetches), so an API on a sibling subdomain must set it
      // for the shared parent. Unset, the cookie stays host-only, which is
      // right whenever web and API share a host.
      ...(env.AUTH_COOKIE_DOMAIN
        ? { crossSubDomainCookies: { enabled: true, domain: env.AUTH_COOKIE_DOMAIN } }
        : {}),
      // Every demo visitor shares one account. Recording each session's IP
      // and browser would keep a log of strangers' addresses that nobody
      // needs, and the demo has no use for it.
      ...(env.DEMO_MODE ? { ipAddress: { disableIpTracking: true } } : {}),
    },
    plugins: env.DEMO_MODE ? [demoSignIn()] : [],
    databaseHooks: {
      user: {
        create: {
          after: async (user) => {
            await db.insert(portfolio).values({ userId: user.id, name: "Default" });
          },
        },
      },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;

export async function getUserPortfolio(db: Database, userId: string): Promise<{ id: string }> {
  const [row] = await db
    .select({ id: portfolio.id })
    .from(portfolio)
    .where(eq(portfolio.userId, userId))
    .limit(1);
  if (!row) throw new Error(`No portfolio found for user ${userId}`);
  return row;
}
