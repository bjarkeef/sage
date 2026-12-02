import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../middleware/session";
import type { Database } from "../db/client";
import { createToken, listTokens, revokeToken } from "../services/api-tokens";

const createSchema = z.object({ name: z.string().trim().min(1).max(60) });

/** Personal access tokens for agent clients, managed from Settings. Behind the
 *  session middleware: a token can never mint or list tokens, only a signed-in
 *  browser can. */
export function apiTokensRoutes(db: Database) {
  const app = new Hono<AppEnv>();

  app.get("/", async (c) => c.json({ tokens: await listTokens(db, c.get("user").id) }));

  app.post("/", async (c) => {
    const parsed = createSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success)
      return c.json({ error: "A token needs a name of 1 to 60 characters." }, 400);
    const result = await createToken(db, c.get("user").id, parsed.data.name);
    if (!result.ok) return c.json({ error: "limit_reached" }, 409);
    return c.json(result.token, 201);
  });

  app.delete("/:id", async (c) => {
    const id = c.req.param("id");
    if (!z.string().uuid().safeParse(id).success) return c.body(null, 404);
    const revoked = await revokeToken(db, c.get("user").id, id);
    return c.body(null, revoked ? 204 : 404);
  });

  return app;
}
