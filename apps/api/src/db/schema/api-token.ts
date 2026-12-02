import { pgTable, text, timestamp, uuid, index } from "drizzle-orm/pg-core";
import { user } from "./auth";

/** A personal access token for agent clients (the MCP endpoint). Only a
 *  SHA-256 of the secret is stored: the token is shown once at creation and
 *  cannot be recovered, only revoked. `prefix` is the first characters of the
 *  secret, kept so the settings list can tell two tokens apart. Tokens are
 *  read-only by construction: nothing but `/mcp` accepts them, and `/mcp`
 *  exposes no writes. */
export const apiToken = pgTable(
  "api_token",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    prefix: text("prefix").notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  },
  (t) => [index("api_token_user_id_idx").on(t.userId)],
);
