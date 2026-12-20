# Sage for Claude

Ask Claude about your own Sage portfolio: what you earned in dividends last
quarter, what is coming next month, how concentrated your income is, or how
you are doing against MSCI World this year. Claude reads the answer from your
own self-hosted Sage server, using the same figures the Sage web app shows.

Everything is **read-only**. No tool can buy, sell, import, edit or delete
anything.

## What you need

- A running Sage instance that you host yourself. Sage is free and open source,
  and its README explains how to set one up.
- Your Sage server connected to Claude. Each Sage runs at its own address, so
  the plugin cannot connect for you: it brings the skills, and you add the
  connection once, from the **Agent access** page in Sage. That page walks you
  through it, and the agent access guide in the Sage documentation covers each
  Claude app.

## What it adds

The connection gives Claude seven read-only tools: holdings, dividend income,
individual dividend payments, performance against benchmarks,
diversification, your goal, and the transaction ledger. The plugin adds three
skills that put them to work:

- **Dividend review**: what landed in the last 30 days, what is coming in the
  next 60, forward against trailing income, and concentration.
- **Portfolio checkup**: returns against a benchmark, risk, concentration,
  diversification and progress toward your goal.
- **Income statement**: the dividends in your Sage ledger for a calendar year,
  by payer and by month, for bookkeeping. It marks the payments Sage added
  itself, so you can check them against your broker, and separates withholding
  your broker reported from Sage's estimate. It is not tax advice.

The skills describe; they do not recommend trades.

## What it sends, and where

- The plugin is three skills: written instructions for Claude, with no code
  or connections of its own. It sends nothing and stores nothing.
- The skills use the Sage tools you connected yourself. What those tools
  return goes to Claude, and so to Anthropic under the terms of your Claude
  plan. That can be your whole portfolio: positions, amounts, dividends and
  transactions. Nothing goes to any other service.
- You can revoke Claude's access in Sage at any time, and Sage shows when it
  was last used.

## License

AGPL-3.0-only, like the rest of Sage. Sage is not financial advice.
