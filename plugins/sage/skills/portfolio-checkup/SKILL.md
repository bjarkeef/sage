---
name: portfolio-checkup
description: Give the owner a health check of their Sage portfolio - returns against a benchmark, risk, concentration and diversification, and progress toward their goal. Use when asked how the portfolio is doing, for a checkup, a quarterly review, or "am I too concentrated".
---

# Portfolio checkup

Uses the Sage MCP tools (`get_holdings`, `get_dividend_income` and so on). All of them only read. If they are not available, stop and tell the owner to connect their Sage server first: create a token under Settings → Agent access in Sage and run the `claude mcp add` command shown there. https://github.com/bjarkeef/sage/blob/main/docs/MCP.md covers other apps.

1. `get_holdings` for positions, weights and totals.
2. `get_performance` with `range` = "1Y" and `benchmarks` = ["msci-world", "sp500"]. If the owner names another range, use that.
3. `get_diversification` for sector (both `plain` and `xray`), country, region, asset class and currency.
4. `get_goal` for the goal and its projection, if one is set.

Write it up under these headings:

- **Return**: the time-weighted return (`twr`, and `twrAnnualized` when the range is over a year) next to each benchmark's. These are fractions, so 0.084 is 8.4%. Mention volatility and maximum drawdown in one sentence.
- **Concentration**: the largest position's weight and the top five combined. Use the X-Ray sector view when funds are a large part of the book, because a fund otherwise counts as one line.
- **Exposure**: the biggest sector, country and currency weights, and the size of the `Unknown` bucket if it is over 5%.
- **Goal**: whether the projection reaches the goal and in which year, or why there is no projection (`reasonCode`).
- **Data caveats**: anything the payload flags, such as `fxIncomplete`, `fxStale`, `historyIncomplete`, `stalePrices` or `basisMismatches`.

Rules:

- Quote figures as Sage returns them, with their currency.
- Describe what the numbers show. Do not tell the owner to buy or sell anything.
