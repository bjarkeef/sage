---
name: income-statement
description: Build a statement of the dividends in the owner's Sage ledger for a calendar year, by payer and by month, for bookkeeping or a tax return. Use when asked for dividends received in a year, a dividend tax summary, or an income statement.
---

# Dividend income statement

Uses the Sage tools (`get_holdings`, `get_dividend_income` and so on). All of them only read. If they are not available, stop and tell the owner that their Sage server is not connected to Claude yet, and that the Sage documentation on agent access explains how to connect it.

1. Ask which year if the owner did not say. Default to the last full calendar year.
2. Call `list_dividend_payments` with `from` = "<year>-01-01", `to` = "<year>-12-31" and `certainty` = ["paid"]. Paid rows are the dividends in the owner's Sage ledger for that year.
3. Also call `list_transactions` with `type` = "dividend", the same dates and `limit` = 1000, to show each entry in the currency it was recorded in. If `truncated` is true, the year has more entries than one call returns: split it into quarters and call once per quarter. Each entry's `source` says where it came from:
   - empty: the owner entered or imported it, so it reflects their broker's record.
   - `auto`: Sage added it from the issuer's payment history and the shares held, because "Add dividends automatically" is on. It is what the owner was owed, not a confirmation that the cash arrived.
   - `custom-income`: Sage generated it from the income rate the owner set on a custom holding.
4. Produce:
   - A table by payer: symbol, name, number of payments, gross total, withholding, currency, and how many of those payments Sage added rather than the owner recorded.
   - A table by month: month, total.
   - The year's total per currency. Never add amounts in different currencies together.
   - If any entries are `auto` or `custom-income`, say so in one sentence with their count and total, and suggest checking them against the broker's annual statement.
5. On a dividend entry, `quantity` × `price` is the payment before withholding and `fee` (in `feeCurrency`) is the tax withheld. On an entry the owner recorded, `fee` is the withholding their broker reported; an empty `fee` means none was recorded, not that none was taken. On an `auto` or `custom-income` entry, `fee` is Sage's estimate at the single dividend tax rate the owner set, and empty when no rate is set. Show withholding per payer and per currency, and label the estimated part as an estimate.
6. End with one line saying the statement comes from the owner's Sage ledger, that withholding is shown as recorded or estimated as described above, and that it is not tax advice.

If there are no paid rows for the year, say so and check `list_transactions` for that year before concluding nothing was received.
