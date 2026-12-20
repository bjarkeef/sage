---
name: portfolio-checkup
description: Give the owner a health check of their Sage portfolio - returns against a benchmark, risk, concentration and diversification, and progress toward their goal. Use when asked how the portfolio is doing, for a checkup, a quarterly review, or "am I too concentrated".
---

# Portfolio checkup

Uses the Sage tools (`get_holdings`, `get_dividend_income` and so on). All of them only read. If they are not available, stop and tell the owner that their Sage server is not connected to Claude yet, and that the Sage documentation on agent access explains how to connect it.

1. `get_holdings` for positions, weights and totals. Each position's `weight` is a fraction of the book's market value (0.25 = 25%); it is null when the position has no price or when the book spans currencies Sage has no rate for.
2. `get_performance` with `range` = "1Y" and `benchmarks` = ["msci-world", "sp500"]. If the owner names another range, use that.
3. `get_diversification` for sector (both `plain` and `xray`), country, region, asset class and currency.
4. `get_goal` for the goal and its projection, if one is set.

Write it up under these headings:

- **Return**: the time-weighted return (`twr`, and `twrAnnualized` when the range is over a year) next to each benchmark's. These are fractions, so 0.084 is 8.4%. Mention volatility and maximum drawdown in one sentence.
- **Concentration**: the largest position's weight and the top five combined. If weights are null, say why rather than working them out across currencies. Use the X-Ray sector view when funds are a large part of the book, because a fund otherwise counts as one line.
- **Exposure**: the biggest sector, country and currency weights, and the size of the `Unknown` bucket if it is over 5%.
- **Goal**: if `goal` is null, the owner has not set one: say so in one line and leave it there. Otherwise, whether the projection reaches the goal and in which year, or, when `result` is null, why there is no projection (`reasonCode`).
- **Data caveats**: anything the payload flags, such as `fxIncomplete`, `fxStale`, `historyIncomplete`, `stalePrices` or `basisMismatches`.

Rules:

- Quote figures as Sage returns them, with their currency.
- Describe what the numbers show. Do not tell the owner to buy or sell anything.
