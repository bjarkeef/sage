import { readServerConfig, runtimeConfigScript } from "../../lib/runtime-config";

/** Read on every request: the point is to reflect the environment the server is
 *  running with now, not the one it was built in. See lib/runtime-config.ts. */
export const dynamic = "force-dynamic";

export function GET(): Response {
  return new Response(runtimeConfigScript(readServerConfig()), {
    headers: {
      "content-type": "text/javascript; charset=utf-8",
      // Cheap to serve and wrong if stale: after an operator changes the API
      // URL, a cached copy would point the browser at the old one.
      "cache-control": "no-store",
    },
  });
}
