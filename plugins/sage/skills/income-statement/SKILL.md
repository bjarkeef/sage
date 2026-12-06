---
name: income-statement
description: Build a statement of the dividends actually received in a calendar year from the owner's Sage portfolio, by payer and by month, for bookkeeping or a tax return. Use when asked for dividends received in a year, a dividend tax summary, or an income statement.
---

# Dividend income statement

Uses the Sage MCP tools (`get_holdings`, `get_dividend_income` and so on). All of them only read. If they are not available, stop and tell the owner to connect their Sage server first: create a token under Settings → Agent access in Sage and run the `claude mcp add` command shown there. https://github.com/bjarkeef/sage/blob/main/docs/MCP.md covers other apps.

1. Ask which year if the owner did not say. Default to the last full calendar year.
2. Call `list_dividend_payments` with `from` = "<year>-01-01", `to` = "<year>-12-31" and `certainty` = ["paid"]. Paid rows come from the owner's own ledger, so they are what actually landed.
3. Also call `list_transactions` with `type` = "dividend" and the same dates, to show each entry in the currency it was recorded in.
4. Produce:
   - A table by payer: symbol, name, number of payments, total, currency.
   - A table by month: month, total.
   - The year's total per currency. Never add amounts in different currencies together.
5. End with one line saying the statement comes from the owner's own records in Sage, that withholding tax is shown only where the ledger recorded it, and that it is not tax advice.

If there are no paid rows for the year, say so and check `list_transactions` for that year before concluding nothing was received.
