import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_API_URL,
  readServerConfig,
  runtimeConfig,
  runtimeConfigScript,
} from "./runtime-config";

// A node test file: there is no `window` until a test stubs one, which is
// exactly the server/browser split runtimeConfig() branches on.
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("readServerConfig", () => {
  it("reads the environment it is given, not the one it was built with", () => {
    expect(
      readServerConfig({
        NEXT_PUBLIC_SAGE_API_URL: "https://api.sage.example.com",
        NEXT_PUBLIC_LOGO_DEV_TOKEN: "pk_operator",
      }),
    ).toEqual({ apiUrl: "https://api.sage.example.com", logoDevToken: "pk_operator" });
  });

  it("falls back to localhost and no key", () => {
    vi.stubEnv("NEXT_PUBLIC_SAGE_API_URL", "");
    vi.stubEnv("NEXT_PUBLIC_LOGO_DEV_TOKEN", "");
    expect(readServerConfig({})).toEqual({ apiUrl: DEFAULT_API_URL, logoDevToken: null });
  });

  it("treats an empty value as unset", () => {
    // Compose passes `${VAR:-}` through as an empty string, not as absent.
    vi.stubEnv("NEXT_PUBLIC_SAGE_API_URL", "");
    expect(readServerConfig({ NEXT_PUBLIC_SAGE_API_URL: "" }).apiUrl).toBe(DEFAULT_API_URL);
  });

  it("drops a trailing slash, which would otherwise double up in every path", () => {
    expect(readServerConfig({ NEXT_PUBLIC_SAGE_API_URL: "https://api.example.com/" }).apiUrl).toBe(
      "https://api.example.com",
    );
  });
});

describe("runtimeConfig on the server", () => {
  it("reads the process environment", () => {
    vi.stubEnv("NEXT_PUBLIC_SAGE_API_URL", "https://api.sage.example.com");
    expect(runtimeConfig().apiUrl).toBe("https://api.sage.example.com");
  });
});

describe("runtimeConfig in the browser", () => {
  it("uses what /runtime-config.js injected", () => {
    vi.stubGlobal("window", {
      __SAGE_CONFIG__: { apiUrl: "http://192.168.1.10:3001", logoDevToken: null },
    });
    expect(runtimeConfig().apiUrl).toBe("http://192.168.1.10:3001");
  });

  it("falls back when nothing was injected", () => {
    vi.stubGlobal("window", {});
    vi.stubEnv("NEXT_PUBLIC_SAGE_API_URL", "");
    expect(runtimeConfig().apiUrl).toBe(DEFAULT_API_URL);
  });
});

describe("runtimeConfigScript", () => {
  it("round-trips through the script it serves", () => {
    const config = { apiUrl: "https://api.example.com", logoDevToken: "pk_x" };
    const script = runtimeConfigScript(config);
    const prefix = "window.__SAGE_CONFIG__=";
    expect(script.startsWith(prefix)).toBe(true);
    expect(JSON.parse(script.slice(prefix.length).trim().replace(/;$/, ""))).toEqual(config);
  });

  it("cannot close a script element", () => {
    const script = runtimeConfigScript({ apiUrl: "</script><script>alert(1)", logoDevToken: null });
    expect(script).not.toContain("</script>");
  });
});
