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
- Sage connected to Claude as an MCP server. Each Sage runs at its own address,
  so the plugin cannot connect for you; it brings the skills, and you add the
  connection once.

## Set up

**1. Connect Sage.** In Sage, open **Settings → Agent access** and create a
token. It starts with `sage_pat_` and can only read. Sage then shows the
command for Claude Code with your endpoint and token filled in:

```sh
claude mcp add --transport http sage http://localhost:3001/mcp \
  --header "Authorization: Bearer sage_pat_..."
```

The endpoint has to be reachable from wherever the connection is made. In
Claude Code on the same machine or network as Sage, `localhost` or a LAN
address works. Apps that connect from the cloud need your API reachable from
the internet over HTTPS; read the exposure notes in
[DEPLOYMENT.md](https://github.com/bjarkeef/sage/blob/main/docs/DEPLOYMENT.md)
before you do that. [docs/MCP.md](https://github.com/bjarkeef/sage/blob/main/docs/MCP.md)
covers Claude Desktop and other clients.

**2. Install the plugin.** In Claude Code:

```text
/plugin install sage-portfolio --marketplace bjarkeef/sage
```

On Claude Code older than 2.1.275, add the marketplace first:

```text
/plugin marketplace add bjarkeef/sage
/plugin install sage-portfolio@sage
```

## What it adds

The connection from step 1 gives Claude seven read-only tools: holdings,
dividend income, individual dividend payments, performance against
benchmarks, diversification, your goal, and the transaction ledger. The
plugin adds three skills that put them to work:

- **Dividend review**: what landed in the last 30 days, what is coming in the
  next 60, forward against trailing income, and concentration.
- **Portfolio checkup**: returns against a benchmark, risk, concentration,
  diversification and progress toward your goal.
- **Income statement**: the dividends actually received in a calendar year, by
  payer and by month, for bookkeeping. It is not tax advice.

The skills describe; they do not recommend trades.

## What it sends, and where

- The plugin is three skills: instructions for Claude, with no code, hooks or
  connections of its own. It sends nothing and stores nothing.
- The skills call the Sage tools you connected in step 1. What those tools
  return goes to Claude, and so to Anthropic under the terms of your Claude
  plan. That can be your whole portfolio: positions, amounts, dividends and
  transactions. Nothing goes to any other service.
- You can revoke the token in Sage at any time; Claude loses access on its next
  call. Settings → Agent access shows when each token was last used.

More detail, other MCP clients and the full tool list:
[docs/MCP.md](https://github.com/bjarkeef/sage/blob/main/docs/MCP.md).

## License

AGPL-3.0-only, like the rest of Sage. Sage is not financial advice.
