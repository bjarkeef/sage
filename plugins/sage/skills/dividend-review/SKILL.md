---
name: dividend-review
description: Review the owner's dividend income from their Sage portfolio - what was paid recently, what is coming, how forward income has changed and how concentrated it is. Use when asked for a dividend review, a monthly income check-in, "what did I get paid", or "what's coming up".
---

# Dividend review

Uses the Sage MCP tools (`get_holdings`, `get_dividend_income` and so on). All of them only read. If they are not available, stop and tell the owner to connect their Sage server first: create a token under Settings → Agent access in Sage and run the `claude mcp add` command shown there. https://github.com/bjarkeef/sage/blob/main/docs/MCP.md covers other apps.

1. Call `get_dividend_income` for the twelve-month picture: `summary.trailingTwelveMonthIncome`, `summary.projectedTwelveMonthIncome`, `summary.monthlyBreakdown`, `perHolding` and `incomeByGroup`.
2. Call `list_dividend_payments` twice:
   - received: `from` = 30 days ago, `to` = today, `certainty` = ["paid"]
   - coming: `from` = tomorrow, `to` = 60 days ahead (all certainties)
3. Write the review in this order, in plain sentences:
   - **Landed**: the total paid in the last 30 days and the three largest payers.
   - **Coming**: the next payments by date. Say which are declared by the issuer and which are Sage's estimate, because an estimate can still move or be cut.
   - **Run rate**: forward twelve-month income against trailing twelve-month income, as an amount and a percentage. Name the holdings that explain most of the difference.
   - **Concentration**: the share of forward income from the largest payer and from the top five (`perHolding[].incomeShare`). Flag any single payer above 15%.
   - **Growth**: holdings whose `trend` or `cagr5y` shows a cut or a stall.

Rules:

- Keep amounts as Sage returns them and state the currency. Do not convert currencies yourself; if `fxIncomplete` is true, say that some totals leave out a currency.
- If `dividendTaxRate` is set, mention that the figures are before that withholding unless the field says otherwise.
- Describe; do not recommend trades.
