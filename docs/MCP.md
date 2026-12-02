# Ask your portfolio: Sage over MCP

Sage can answer questions from Claude and other AI assistants that speak the
[Model Context Protocol](https://modelcontextprotocol.io). Ask "what did I
earn in dividends last quarter?", "how concentrated is my income?" or "how am I
doing against MSCI World this year?" and the assistant reads the answer from
your own Sage server.

Agent access is **read-only** and **off until you create a token**.

## What an assistant can read

| Tool                     | What it returns                                                                                                                          |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `get_holdings`           | Every open position with quantity, cost, value, gain, daily change, dividends received and weight, plus totals.                          |
| `get_dividend_income`    | Trailing and forward twelve-month income, income by month and by year, forward income per holding with its growth rate, income by group. |
| `list_dividend_payments` | Individual payments, received and expected, each marked paid, confirmed, declared or estimated. Filter by dates, ticker and certainty.   |
| `get_performance`        | Time-weighted return, volatility, drawdown, best and worst day, and total-return benchmarks, over 1W to ALL.                             |
| `get_diversification`    | Weights by sector (plain and X-Ray), country, region, asset class and currency, and the largest look-through holdings.                   |
| `get_goal`               | Your goal and the projection of when you reach it.                                                                                       |
| `list_transactions`      | The ledger, newest first, filtered by ticker, type and dates.                                                                            |

They are the same figures the web app shows, computed by the same code. There
is no tool that buys, sells, imports, edits or deletes anything, and a token
cannot reach any other part of the API.

## Connect

### 1. Create a token

In Sage, open **Settings → Agent access**, name the token after where it will
be used, and select **Create token**. Copy it straight away: Sage stores only
a hash of it and cannot show it again. Revoke it from the same list whenever
you like; the assistant loses access on its next call.

The endpoint is your API's address plus `/mcp`, for example
`http://localhost:3001/mcp` on the default Docker Compose setup. It is the
same address the browser uses for the API (`NEXT_PUBLIC_SAGE_API_URL`).

### 2. Connect your assistant

**Claude Code, with the plugin.** The plugin adds the connection and three
skills: a dividend review, a portfolio checkup and a yearly income statement.

```text
/plugin marketplace add bjarkeef/sage
/plugin install sage@sage
```

Claude Code asks for your API URL and token when the plugin is enabled, and
keeps the token in your system's credential store.

**Claude Code, connection only.** Settings → Agent access shows this command
with your token filled in:

```sh
claude mcp add --transport http sage http://localhost:3001/mcp \
  --header "Authorization: Bearer sage_pat_..."
```

**Claude Desktop and other clients that only start local servers.** Bridge
to the HTTP endpoint with [`mcp-remote`](https://www.npmjs.com/package/mcp-remote).
In `claude_desktop_config.json`, with the header passed through `env`
because some clients split arguments that contain spaces:

```json
{
  "mcpServers": {
    "sage": {
      "command": "npx",
      "args": [
        "-y",
        "mcp-remote",
        "http://localhost:3001/mcp",
        "--header",
        "Authorization:${SAGE_AUTH}"
      ],
      "env": { "SAGE_AUTH": "Bearer sage_pat_..." }
    }
  }
}
```

**Anything else.** The endpoint is standard Streamable HTTP. Send JSON-RPC as
a `POST` with `Authorization: Bearer <token>` and
`Accept: application/json, text/event-stream`. It is stateless: there are no
sessions, so `GET` and `DELETE` answer 405.

Web-based assistants that connect from their own cloud, such as custom
connectors on claude.ai, need your API reachable from the internet. Most
self-hosted instances are not, and should not be just for this; see the
exposure notes in [`DEPLOYMENT.md`](./DEPLOYMENT.md).

## Privacy

Sage itself sends nothing anywhere. But **whatever a tool returns goes to the
assistant you connected**, and from there to the company that runs its model,
under that company's terms. That can be your whole book: positions, amounts,
dividends and transactions.

- Connect only assistants you would show your portfolio to.
- Use one token per assistant, so you can revoke one without the others.
- Settings → Agent access shows when each token was last used. A token you do
  not recognise being used is a reason to revoke it.
- Tokens are stored as SHA-256 hashes. A database dump does not contain a
  usable token.

## Trying it on the demo

A Sage instance running as a public demo (see "Running a public demo" in
[`DEPLOYMENT.md`](./DEPLOYMENT.md)) can publish one read-only token for its
invented portfolio, so you can try the tools before installing anything. Use
the demo's API address with `/mcp` and the token it publishes, exactly as in
[Connect](#connect). Tokens cannot be created or revoked on a demo.

## For developers

The server is `apps/api/src/mcp/server.ts`; each tool is a thin wrapper over
the view builders in `apps/api/src/services/`, which the web routes use too.
Tokens live in `apps/api/src/services/api-tokens.ts` and are accepted only by
the middleware mounted on `/mcp`. The plugin is in `plugins/sage/`.

New tools should stay read-only. A tool that writes would need its own scope
on the token and its own confirmation story, and that is a design discussion
before it is a pull request.
