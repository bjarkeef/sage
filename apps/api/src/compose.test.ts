import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/** Reads the real docker-compose.yml, the same way env.test.ts reads the
 *  shipped .env.example: a guard is only worth having if it fails when someone
 *  edits the actual file. */
const compose = readFileSync(new URL("../../../docker-compose.yml", import.meta.url), "utf8");
/** The same stack from the published images (deploy/compose.yml). */
const published = readFileSync(new URL("../../../deploy/compose.yml", import.meta.url), "utf8");

/** Everything under `services:` and before the next top-level key — without
 *  the bound, the trailing `volumes:` block's entries parse as services. */
function servicesBody(yaml: string): string {
  const after = yaml.split(/^services:\s*$/m)[1] ?? "";
  const end = after.search(/^\S/m);
  return end === -1 ? after : after.slice(0, end);
}

/** Top-level service names — two-space indented keys. */
function serviceNames(yaml: string): string[] {
  return [...servicesBody(yaml).matchAll(/^ {2}([a-z][\w-]*):\s*$/gm)].map((m) => m[1]!);
}

/** The block of lines belonging to one service, up to the next service. */
function serviceBlock(yaml: string, name: string): string {
  const body = servicesBody(yaml);
  const start = body.search(new RegExp(`^ {2}${name}:\\s*$`, "m"));
  if (start === -1) return "";
  const rest = body.slice(start).replace(/^ {2}\S.*\n/, "");
  const next = rest.search(/^ {2}\S/m);
  return next === -1 ? rest : rest.slice(0, next);
}

describe("docker-compose", () => {
  it("declares the three services the self-host stack needs", () => {
    expect(serviceNames(compose).sort()).toEqual(["api", "db", "web"]);
  });

  // Sage is meant to be left running on a box the operator does not sit in
  // front of. Without a restart policy, a reboot or a crashed container leaves
  // it down until someone notices — and "someone notices" for a personal
  // portfolio tracker means the next time they wanted to look at it.
  it("restarts every service, so a reboot does not silently take Sage down", () => {
    for (const name of serviceNames(compose)) {
      expect(serviceBlock(compose, name), `service "${name}" has no restart policy`).toMatch(
        /^\s*restart:\s*unless-stopped$/m,
      );
    }
  });

  // `always` would restart a container the operator deliberately stopped.
  it("does not use a policy that overrides a deliberate stop", () => {
    expect(compose).not.toMatch(/^\s*restart:\s*always$/m);
  });

  // Next freezes NEXT_PUBLIC_* into the browser bundle at build time. That is
  // how `NEXT_PUBLIC_SAGE_API_URL` once shipped broken: compose set it at
  // runtime, the Dockerfile never declared it, and every install not on
  // localhost loaded the page and then failed every request. A published image
  // cannot have it built in at all, so the web app now reads both values at
  // run time (apps/web/lib/runtime-config.ts). The guard is that nothing reads
  // one the old way: a literal `process.env.NEXT_PUBLIC_*` anywhere else in
  // the web app would be frozen at whatever CI built with.
  it("reads every NEXT_PUBLIC_* in the web app through the runtime config", () => {
    const offenders: string[] = [];
    let runtimeModuleReads = 0;
    const walk = (dir: URL) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (/^(node_modules|\.next|dist|coverage)$/.test(entry.name)) continue;
        const child = new URL(`${entry.name}${entry.isDirectory() ? "/" : ""}`, dir);
        if (entry.isDirectory()) walk(child);
        else if (/\.(ts|tsx)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) {
          const reads = readFileSync(child, "utf8").match(/process\.env\.NEXT_PUBLIC_\w+/g) ?? [];
          if (child.pathname.endsWith("/lib/runtime-config.ts")) runtimeModuleReads += reads.length;
          else if (reads.length > 0) offenders.push(`${child.pathname}: ${reads.join(", ")}`);
        }
      }
    };
    walk(new URL("../../../apps/web/", import.meta.url));

    // A guard that asserts nothing is worse than no guard: if the scan finds
    // nothing even in the module that owns these, the walk broke.
    expect(runtimeModuleReads).toBeGreaterThan(0);
    expect(offenders, "read these through runtimeConfig() instead").toEqual([]);
  });

  it("passes the browser's settings to the web container at run time", () => {
    for (const file of [compose, published]) {
      const web = serviceBlock(file, "web");
      expect(web).toMatch(/^\s*NEXT_PUBLIC_SAGE_API_URL:/m);
      expect(web).toMatch(/^\s*NEXT_PUBLIC_LOGO_DEV_TOKEN:/m);
      // A build arg would now be dead weight that reads as if it mattered.
      expect(web).not.toMatch(/^\s*args:/m);
    }
  });

  // Postgres holds the whole book; exposing it on the public interface is the
  // one mistake in this file that cannot be undone by editing it later.
  it("keeps Postgres bound to loopback", () => {
    // The host port is configurable (POSTGRES_PORT) because 5432 is so often
    // already taken, but the 127.0.0.1 prefix is not up for configuration:
    // that is what keeps the database off the public interface. Assert the
    // binding, not the number.
    const dbBlock = serviceBlock(compose, "db");
    expect(dbBlock).toMatch(/"127\.0\.0\.1:\$\{POSTGRES_PORT:-5432\}:5432"/);
    expect(dbBlock).not.toMatch(/^\s*-\s*"?\d+:5432"?\s*$/m);
  });
});

describe("deploy/compose.yml (published images)", () => {
  // The two files describe one stack, one built and one pulled. Where they
  // differ, a self-hoster's experience depends on which README line they
  // followed; these are the properties neither may lose.
  it("declares the same services as the source build", () => {
    expect(serviceNames(published).sort()).toEqual(serviceNames(compose).sort());
  });

  it("restarts every service", () => {
    for (const name of serviceNames(published)) {
      expect(serviceBlock(published, name), `service "${name}" has no restart policy`).toMatch(
        /^\s*restart:\s*unless-stopped$/m,
      );
    }
  });

  it("keeps Postgres bound to loopback", () => {
    expect(serviceBlock(published, "db")).toMatch(/"127\.0\.0\.1:\$\{POSTGRES_PORT:-5432\}:5432"/);
  });

  it("pulls images rather than building them", () => {
    expect(published).not.toMatch(/^\s*build:/m);
    expect(serviceBlock(published, "api")).toMatch(
      /^\s*image: .*-api:\$\{SAGE_VERSION:-latest\}$/m,
    );
    expect(serviceBlock(published, "web")).toMatch(
      /^\s*image: .*-web:\$\{SAGE_VERSION:-latest\}$/m,
    );
  });

  it("gives the api the same environment as the source build", () => {
    const keys = (yaml: string) =>
      [...serviceBlock(yaml, "api").matchAll(/^ {6}([A-Z_]+):/gm)].map((m) => m[1]).sort();
    expect(keys(published)).toEqual(keys(compose));
  });
});
