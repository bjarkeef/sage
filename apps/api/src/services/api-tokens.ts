import { createHash, randomBytes } from "node:crypto";
import { and, count, desc, eq } from "drizzle-orm";
import type { Database } from "../db/client";
import { apiToken } from "../db/schema";

/** Every token starts with this, so a leaked one is recognisable to secret
 *  scanners and to the person who finds it in a config file. */
export const TOKEN_PREFIX = "sage_pat_";

/** Characters of the secret kept in the clear, prefix included, so the
 *  settings list can tell tokens apart without being able to use one. */
const VISIBLE_CHARS = TOKEN_PREFIX.length + 4;

/** A person has a handful of agent clients, not hundreds. The cap keeps a
 *  runaway script from filling the table. */
export const MAX_TOKENS_PER_USER = 20;

export interface ApiTokenDTO {
  id: string;
  name: string;
  prefix: string;
  createdAt: string;
  lastUsedAt: string | null;
}

export function hashToken(secret: string): string {
  return createHash("sha256").update(secret).digest("hex");
}

export function generateTokenSecret(): string {
  return TOKEN_PREFIX + randomBytes(32).toString("base64url");
}

function toDTO(row: typeof apiToken.$inferSelect): ApiTokenDTO {
  return {
    id: row.id,
    name: row.name,
    prefix: row.prefix,
    createdAt: row.createdAt.toISOString(),
    lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
  };
}

export async function listTokens(db: Database, userId: string): Promise<ApiTokenDTO[]> {
  const rows = await db
    .select()
    .from(apiToken)
    .where(eq(apiToken.userId, userId))
    .orderBy(desc(apiToken.createdAt));
  return rows.map(toDTO);
}

export type CreateTokenResult =
  { ok: true; token: ApiTokenDTO & { secret: string } } | { ok: false; reason: "limit_reached" };

/** Create a token and return its secret. This is the only time the secret
 *  exists outside the client: only its hash is stored. */
export async function createToken(
  db: Database,
  userId: string,
  name: string,
): Promise<CreateTokenResult> {
  const [existing] = await db
    .select({ n: count() })
    .from(apiToken)
    .where(eq(apiToken.userId, userId));
  if ((existing?.n ?? 0) >= MAX_TOKENS_PER_USER) return { ok: false, reason: "limit_reached" };

  const secret = generateTokenSecret();
  const [row] = await db
    .insert(apiToken)
    .values({
      userId,
      name,
      prefix: secret.slice(0, VISIBLE_CHARS),
      tokenHash: hashToken(secret),
    })
    .returning();
  return { ok: true, token: { ...toDTO(row!), secret } };
}

/** Delete one of the user's tokens. False when there was no such token for
 *  this user, which includes someone else's id. */
export async function revokeToken(db: Database, userId: string, id: string): Promise<boolean> {
  const deleted = await db
    .delete(apiToken)
    .where(and(eq(apiToken.id, id), eq(apiToken.userId, userId)))
    .returning({ id: apiToken.id });
  return deleted.length > 0;
}

/** The user a presented secret belongs to, or null. Stamps `lastUsedAt` in
 *  the same statement, so a lookup is one round trip. */
export async function resolveToken(db: Database, secret: string): Promise<string | null> {
  if (!secret.startsWith(TOKEN_PREFIX)) return null;
  const [row] = await db
    .update(apiToken)
    .set({ lastUsedAt: new Date() })
    .where(eq(apiToken.tokenHash, hashToken(secret)))
    .returning({ userId: apiToken.userId });
  return row?.userId ?? null;
}
