# Sage for Claude

Ask Claude about your own [Sage](https://github.com/bjarkeef/sage) portfolio:
what you earned in dividends last quarter, what is coming next month, how
concentrated your income is, or how you are doing against MSCI World this
year. Claude reads the answer from your own self-hosted Sage server, using the
same figures the Sage web app shows.

Everything is **read-only**. No tool can buy, sell, import, edit or delete
anything.

## What you need

- A running Sage instance that you host yourself. Sage is free and open source;
  the [quick start](https://github.com/bjarkeef/sage#quick-start) sets one up
  with Docker Compose. You can look around Sage first at
  [demo.trysage.eu](https://demo.trysage.eu), which uses fictional data and
  does not offer agent access.
- An access token. In Sage, open **Settings → Agent access**, create a token
  and copy it. It starts with `sage_pat_` and can only read.

## Install

In Claude Code:

```text
/plugin install sage --marketplace bjarkeef/sage
```

On Claude Code older than 2.1.275, add the marketplace first:

```text
/plugin marketplace add bjarkeef/sage
/plugin install sage@sage
```

When you enable the plugin, Claude asks for two values:

| Setting           | What to enter                                                                                                    |
| ----------------- | ---------------------------------------------------------------------------------------------------------------- |
| Sage MCP endpoint | The endpoint shown under Settings → Agent access: your API address plus `/mcp`, e.g. `http://localhost:3001/mcp` |
| Sage access token | The `sage_pat_...` token. It is marked sensitive and kept in your system's credential store, not in a file.      |

The endpoint has to be reachable from wherever the connection is made. In
Claude Code on the same machine or network as Sage, `localhost` or a LAN
address works. Apps that connect from the cloud need your API reachable from
the internet over HTTPS; read the exposure notes in
[DEPLOYMENT.md](https://github.com/bjarkeef/sage/blob/main/docs/DEPLOYMENT.md)
before you do that.

## What it adds

**One MCP connection** to your Sage server, with seven read-only tools:
holdings, dividend income, individual dividend payments, performance against
benchmarks, diversification, your goal, and the transaction ledger.

**Three skills:**

- **Dividend review**: what landed in the last 30 days, what is coming in the
  next 60, forward against trailing income, and concentration.
- **Portfolio checkup**: returns against a benchmark, risk, concentration,
  diversification and progress toward your goal.
- **Income statement**: the dividends actually received in a calendar year, by
  payer and by month, for bookkeeping. It is not tax advice.

The skills describe; they do not recommend trades.

## What it sends, and where

- The plugin runs no code of its own and has no hooks. It connects to the one
  endpoint you configure and sends your token with each request.
- What a tool returns goes to Claude, and so to Anthropic under the terms of
  your Claude plan. That can be your whole portfolio: positions, amounts,
  dividends and transactions.
- Nothing goes to any other service. The plugin stores nothing itself.
- You can revoke the token in Sage at any time; Claude loses access on its next
  call. Settings → Agent access shows when each token was last used.

More detail, other MCP clients and the full tool list:
[docs/MCP.md](https://github.com/bjarkeef/sage/blob/main/docs/MCP.md).

## License

AGPL-3.0-only, like the rest of Sage. Sage is not financial advice.
