import { Hono } from "hono";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import type { AppEnv } from "../middleware/session";
import { createSageMcpServer, type McpDeps } from "../mcp/server";

/**
 * The Model Context Protocol endpoint, over Streamable HTTP.
 *
 * Stateless: each POST builds a server for the token's owner, answers, and is
 * gone. There is nothing to resume, so GET (a server-to-client stream) and
 * DELETE (ending a session) have nothing to act on and answer 405, as the
 * transport spec allows. Responses are plain JSON rather than SSE, because no
 * tool here streams.
 */
export function mcpRoutes(deps: McpDeps, version: string) {
  const app = new Hono<AppEnv>();

  app.post("/", async (c) => {
    const server = createSageMcpServer(deps, c.get("user").id, { version });
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
    try {
      await server.connect(transport);
      return await transport.handleRequest(c.req.raw);
    } finally {
      // The response body is fully built (enableJsonResponse), so closing
      // here cannot cut it short.
      await server.close();
    }
  });

  const notAllowed = () =>
    new Response(
      JSON.stringify({
        jsonrpc: "2.0",
        error: { code: -32000, message: "Method not allowed: this server is stateless." },
        id: null,
      }),
      { status: 405, headers: { Allow: "POST", "Content-Type": "application/json" } },
    );
  app.get("/", notAllowed);
  app.delete("/", notAllowed);

  return app;
}
