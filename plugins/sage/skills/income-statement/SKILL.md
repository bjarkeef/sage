---
name: income-statement
description: Build a statement of the dividends in the owner's Sage ledger for a calendar year, by payer and by month, for bookkeeping or a tax return. Use when asked for dividends received in a year, a dividend tax summary, or an income statement.
---

# Dividend income statement

Uses the Sage tools (`get_holdings`, `get_dividend_income` and so on). All of them only read. If they are not available, stop and tell the owner that their Sage server is not connected to Claude yet, and that the Sage documentation on agent access explains how to connect it.

1. Ask which year if the owner did not say. Default to the last full calendar year.
2. Call `list_dividend_payments` with `from` = "<year>-01-01", `to` = "<year>-12-31" and `certainty` = ["paid"]. Paid rows are the dividends in the owner's Sage ledger for that year.
3. Also call `list_transactions` with `type` = "dividend" and the same dates, to show each entry in the currency it was recorded in. Each entry's `source` says where it came from:
   - empty: the owner entered or imported it, so it reflects their broker's record.
   - `auto`: Sage added it from the issuer's payment history and the shares held, because "Add dividends automatically" is on. It is what the owner was owed, not a confirmation that the cash arrived.
   - `custom-income`: Sage generated it from the income rate the owner set on a custom holding.
4. Produce:
   - A table by payer: symbol, name, number of payments, total, currency, and how many of those payments Sage added rather than the owner recorded.
   - A table by month: month, total.
   - The year's total per currency. Never add amounts in different currencies together.
   - If any entries are `auto` or `custom-income`, say so in one sentence with their count and total, and suggest checking them against the broker's annual statement.
5. Sage keeps no record of the tax withheld on each payment, so do not present any figure as tax withheld. Entries Sage added are gross amounts. Entries the owner recorded are as their broker reported them, which can be gross or net of withholding depending on the broker.
6. End with one line saying the statement comes from the owner's Sage ledger, that Sage keeps no record of withholding tax, and that it is not tax advice.

If there are no paid rows for the year, say so and check `list_transactions` for that year before concluding nothing was received.
