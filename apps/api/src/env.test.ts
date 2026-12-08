import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, it, expect } from "vitest";
import { parseEnv } from "./env";

const base = {
  DATABASE_URL: "postgres://x",
  BETTER_AUTH_SECRET: "test-secret-at-least-32-characters-long",
};

/** Read BETTER_AUTH_SECRET out of a shipped .env.example, so these tests fail
 *  if a placeholder is reworded without updating the guard in env.ts. */
function exampleSecret(relativePath: string): string {
  const path = fileURLToPath(new URL(relativePath, import.meta.url));
  const line = readFileSync(path, "utf8")
    .split("\n")
    .find((l) => l.startsWith("BETTER_AUTH_SECRET="));
  if (!line) throw new Error(`no BETTER_AUTH_SECRET in ${relativePath}`);
  return line.slice("BETTER_AUTH_SECRET=".length).trim();
}

const SHIPPED_EXAMPLE_SECRETS = [
  exampleSecret("../.env.example"),
  exampleSecret("../../../.env.example"),
];

describe("parseEnv", () => {
  it("parses a valid environment with yahoo (default)", () => {
    const env = parseEnv({ ...base, PORT: "4000", NODE_ENV: "test" });
    expect(env).toMatchObject({
      DATABASE_URL: "postgres://x",
      MARKET_DATA_PROVIDER: "yahoo",
      PORT: 4000,
      NODE_ENV: "test",
    });
  });

  it("parses a valid environment with eodhd", () => {
    const env = parseEnv({
      ...base,
      MARKET_DATA_PROVIDER: "eodhd",
      EODHD_API_TOKEN: "test-token",
    });
    expect(env.MARKET_DATA_PROVIDER).toBe("eodhd");
    expect(env.EODHD_API_TOKEN).toBe("test-token");
  });

  it("applies defaults for PORT, NODE_ENV, MARKET_DATA_PROVIDER, and ENRICHMENT_PROVIDER", () => {
    const env = parseEnv(base);
    expect(env.PORT).toBe(3001);
    expect(env.NODE_ENV).toBe("development");
    expect(env.MARKET_DATA_PROVIDER).toBe("yahoo");
    // `yahoo`, not `none`: with no enrichment provider, sector, country and
    // region are `Unknown` for every holding, so a stock install shipped three
    // of Diversification's five dimensions empty. It needs no key and talks to
    // the same host prices already come from.
    expect(env.ENRICHMENT_PROVIDER).toBe("yahoo");
  });

  it("throws when DATABASE_URL is missing", () => {
    expect(() => parseEnv({ ...base, DATABASE_URL: undefined })).toThrow(/DATABASE_URL: Required/);
  });

  it("names the value an enum setting refused", () => {
    expect(() => parseEnv({ ...base, ALLOW_SIGNUP: "yes" })).toThrow(
      /ALLOW_SIGNUP: Invalid value 'yes'\. Expected .*'false'/,
    );
  });

  it("never echoes a rejected secret", () => {
    const secret = "too-short-to-be-a-secret";
    let message = "";
    try {
      parseEnv({ ...base, BETTER_AUTH_SECRET: secret });
    } catch (e) {
      message = (e as Error).message;
    }
    expect(message).toMatch(/BETTER_AUTH_SECRET/);
    expect(message).not.toContain(secret);
  });

  it("throws when EODHD_API_TOKEN is missing and provider is eodhd", () => {
    expect(() => parseEnv({ ...base, MARKET_DATA_PROVIDER: "eodhd" })).toThrow(/EODHD_API_TOKEN/);
  });

  it("does not require EODHD_API_TOKEN when provider is yahoo", () => {
    const env = parseEnv({ ...base, MARKET_DATA_PROVIDER: "yahoo" });
    expect(env.EODHD_API_TOKEN).toBeUndefined();
  });

  it("requires BETTER_AUTH_SECRET", () => {
    expect(() => parseEnv({ DATABASE_URL: "postgres://x" })).toThrow("BETTER_AUTH_SECRET");
  });

  it("defaults AUTH_BASE_URL to http://localhost:3001", () => {
    const env = parseEnv(base);
    expect(env.AUTH_BASE_URL).toBe("http://localhost:3001");
  });

  it("defaults WEB_ORIGIN to http://localhost:3000", () => {
    const env = parseEnv(base);
    expect(env.WEB_ORIGIN).toBe("http://localhost:3000");
  });

  describe("the shipped example secret", () => {
    it("still boots outside production, so the quick start stays one command", () => {
      for (const secret of SHIPPED_EXAMPLE_SECRETS) {
        expect(() =>
          parseEnv({ ...base, BETTER_AUTH_SECRET: secret, NODE_ENV: "development" }),
        ).not.toThrow();
      }
    });

    it("is refused in production, where it would let anyone forge a session", () => {
      // Reads the real .env.example files: if someone rewords a placeholder
      // without updating PLACEHOLDER_SECRETS, this fails rather than quietly
      // leaving self-hosters unguarded.
      for (const secret of SHIPPED_EXAMPLE_SECRETS) {
        expect(() =>
          parseEnv({ ...base, BETTER_AUTH_SECRET: secret, NODE_ENV: "production" }),
        ).toThrow(/BETTER_AUTH_SECRET/);
      }
    });

    it("accepts a real secret in production", () => {
      expect(() =>
        parseEnv({
          ...base,
          BETTER_AUTH_SECRET: "f3a9c2e1b7d40658af219c3e8b5d7042f3a9c2e1b7d40658",
          NODE_ENV: "production",
        }),
      ).not.toThrow();
    });
  });

  // A provider name that is no longer supported must be rejected, not silently
  // defaulted to yahoo: an operator who set MARKET_DATA_PROVIDER=alphavantage
  // deserves a startup error telling them the option is gone, rather than an
  // app that quietly serves different data than they configured.
  it("rejects a provider name that is not supported", () => {
    expect(() => parseEnv({ ...base, MARKET_DATA_PROVIDER: "alphavantage" })).toThrow(
      /MARKET_DATA_PROVIDER/,
    );
    expect(() => parseEnv({ ...base, ENRICHMENT_PROVIDER: "alphavantage" })).toThrow(
      /ENRICHMENT_PROVIDER/,
    );
  });

  it("defaults ALLOW_SIGNUP to true", () => {
    expect(parseEnv(base).ALLOW_SIGNUP).toBe(true);
  });

  it("parses ALLOW_SIGNUP=false", () => {
    expect(parseEnv({ ...base, ALLOW_SIGNUP: "false" }).ALLOW_SIGNUP).toBe(false);
  });

  it("parses a valid environment with twelvedata", () => {
    const env = parseEnv({
      ...base,
      MARKET_DATA_PROVIDER: "twelvedata",
      TWELVEDATA_API_KEY: "test-key",
    });
    expect(env.MARKET_DATA_PROVIDER).toBe("twelvedata");
    expect(env.TWELVEDATA_API_KEY).toBe("test-key");
    // The free plan's allowance, so an unset value can never over-spend a key.
    expect(env.TWELVEDATA_CREDITS_PER_MINUTE).toBe(8);
  });

  it("throws when TWELVEDATA_API_KEY is missing and provider is twelvedata", () => {
    expect(() => parseEnv({ ...base, MARKET_DATA_PROVIDER: "twelvedata" })).toThrow(
      /TWELVEDATA_API_KEY/,
    );
  });

  it("reads TWELVEDATA_CREDITS_PER_MINUTE and refuses zero or negative", () => {
    expect(
      parseEnv({ ...base, TWELVEDATA_CREDITS_PER_MINUTE: "610" }).TWELVEDATA_CREDITS_PER_MINUTE,
    ).toBe(610);
    expect(() => parseEnv({ ...base, TWELVEDATA_CREDITS_PER_MINUTE: "0" })).toThrow();
    expect(() => parseEnv({ ...base, TWELVEDATA_CREDITS_PER_MINUTE: "-5" })).toThrow();
  });

  describe("a setting left blank", () => {
    // `PORT=` uncommented in a .env, or `PORT: ${PORT}` in a compose file with
    // nothing exported, reaches the schema as "". Validated as-is that is a
    // port of 0, an unknown provider, or an empty CORS origin — a boot failure
    // or a silently broken app over a line the self-hoster meant to leave alone.
    const optional = {
      PORT: "",
      NODE_ENV: "",
      MARKET_DATA_PROVIDER: "",
      ENRICHMENT_PROVIDER: "",
      YAHOO_ENABLED: "",
      TWELVEDATA_CREDITS_PER_MINUTE: "  ",
      AUTH_BASE_URL: "",
      WEB_ORIGIN: "",
      ALLOW_SIGNUP: "",
      EODHD_API_TOKEN: "",
      TWELVEDATA_API_KEY: "",
    };

    it("takes its default, exactly as if it were not there", () => {
      expect(parseEnv({ ...base, ...optional })).toEqual(parseEnv(base));
    });

    it("still counts as missing when the setting is required", () => {
      expect(() => parseEnv({ ...base, DATABASE_URL: "" })).toThrow(/DATABASE_URL/);
      expect(() => parseEnv({ ...base, BETTER_AUTH_SECRET: " " })).toThrow(/BETTER_AUTH_SECRET/);
      expect(() =>
        parseEnv({ ...base, MARKET_DATA_PROVIDER: "eodhd", EODHD_API_TOKEN: "" }),
      ).toThrow(/EODHD_API_TOKEN/);
    });
  });

  describe("demo mode", () => {
    const demo = { ...base, DEMO_MODE: "true", ALLOW_SIGNUP: "false" };
    const token = "sage_pat_" + "a".repeat(40);

    it("is off by default, with the proxy untrusted and no cookie domain", () => {
      const env = parseEnv(base);
      expect(env.DEMO_MODE).toBe(false);
      expect(env.TRUST_PROXY).toBe(false);
      expect(env.AUTH_COOKIE_DOMAIN).toBeUndefined();
    });

    it("parses a demo configuration", () => {
      const env = parseEnv({
        ...demo,
        TRUST_PROXY: "true",
        AUTH_COOKIE_DOMAIN: "demo.example.org",
        DEMO_MCP_TOKEN: token,
        DEMO_OPERATOR: "  Example ApS  ",
      });
      expect(env).toMatchObject({
        DEMO_MODE: true,
        TRUST_PROXY: true,
        AUTH_COOKIE_DOMAIN: "demo.example.org",
        DEMO_MCP_TOKEN: token,
        DEMO_OPERATOR: "Example ApS",
      });
    });

    it("refuses a demo with sign-up open, including by default", () => {
      expect(() => parseEnv({ ...base, DEMO_MODE: "true" })).toThrow(/ALLOW_SIGNUP/);
      expect(() => parseEnv({ ...demo, ALLOW_SIGNUP: "true" })).toThrow(/ALLOW_SIGNUP/);
    });

    it("refuses a demo token outside demo mode, or one that is not a Sage token", () => {
      expect(() => parseEnv({ ...base, DEMO_MCP_TOKEN: token })).toThrow(/DEMO_MCP_TOKEN/);
      expect(() => parseEnv({ ...demo, DEMO_MCP_TOKEN: "hunter2" })).toThrow(/DEMO_MCP_TOKEN/);
      expect(() => parseEnv({ ...demo, DEMO_MCP_TOKEN: "sage_pat_short" })).toThrow(
        /DEMO_MCP_TOKEN/,
      );
    });
  });

  describe("YAHOO_ENABLED=false", () => {
    const licensed = { ...base, MARKET_DATA_PROVIDER: "twelvedata", TWELVEDATA_API_KEY: "k" };

    it("is on by default, so a stock install keeps its keyless default", () => {
      expect(parseEnv(base).YAHOO_ENABLED).toBe(true);
    });

    it("turns profile lookups off too when ENRICHMENT_PROVIDER is unset", () => {
      const env = parseEnv({ ...licensed, YAHOO_ENABLED: "false" });
      expect(env.YAHOO_ENABLED).toBe(false);
      expect(env.ENRICHMENT_PROVIDER).toBe("none");
    });

    // The default price provider is Yahoo, so switching Yahoo off without
    // naming another source would boot an instance that can price nothing.
    it("refuses to run with Yahoo as the price provider, including by default", () => {
      expect(() => parseEnv({ ...base, YAHOO_ENABLED: "false" })).toThrow(/MARKET_DATA_PROVIDER/);
      expect(() =>
        parseEnv({ ...base, YAHOO_ENABLED: "0", MARKET_DATA_PROVIDER: "yahoo" }),
      ).toThrow(/MARKET_DATA_PROVIDER/);
    });

    it("reads the value case-insensitively, and still refuses nonsense", () => {
      expect(parseEnv({ ...licensed, YAHOO_ENABLED: "FALSE" }).YAHOO_ENABLED).toBe(false);
      expect(parseEnv({ ...licensed, YAHOO_ENABLED: " False " }).YAHOO_ENABLED).toBe(false);
      expect(parseEnv({ ...base, YAHOO_ENABLED: "TRUE" }).YAHOO_ENABLED).toBe(true);
      expect(() => parseEnv({ ...licensed, YAHOO_ENABLED: "no" })).toThrow(/YAHOO_ENABLED/);
    });

    it("refuses an explicit ENRICHMENT_PROVIDER=yahoo rather than quietly ignore one", () => {
      expect(() =>
        parseEnv({ ...licensed, YAHOO_ENABLED: "false", ENRICHMENT_PROVIDER: "yahoo" }),
      ).toThrow(/ENRICHMENT_PROVIDER/);
      expect(
        parseEnv({ ...licensed, YAHOO_ENABLED: "false", ENRICHMENT_PROVIDER: "none" })
          .ENRICHMENT_PROVIDER,
      ).toBe("none");
    });
  });
});
