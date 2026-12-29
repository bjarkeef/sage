# Changelog

Notable changes to Sage, newest first. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the versions
follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html). Within a
release, entries are grouped by the part of Sage they change, followed by
Keep a Changelog's own Changed, Fixed, Security and Removed sections where a
release has them. Each entry is written for someone running Sage.

## [Unreleased]

### A new look

The first part of Sage 2.0: a calmer interface in light and dark, and a Home page
that answers first.

- Home opens with three figures: what your portfolio should pay you a month, over
  the next year, and a day, with how far that is towards your goal. Then come two
  years of dividends with a line for your 12-month average, the next payments,
  what the portfolio is worth, and when you should reach your goal.
- The menu has five places instead of twelve pages: Home, Portfolio, Income,
  Performance and Goal. Categories, allocation and news are tabs under Portfolio;
  settings and corporate actions are behind the gear at the top right, and
  importing is under Add. No address has changed.
- New colours and typefaces. Green now always means dividends and blue what the
  portfolio is worth. Sage follows your device's light or dark setting until you
  choose one.
- "Confirmed" payments are now called "Declared".
- The display currency is chosen behind the gear.
- Removed: the scrolling income track, the greeting, and the switches in Settings
  that turned parts of the old overview on and off.

### Prices

- Opening Sage after a long break now catches up on every holding in one visit.
  Before, it fetched new prices for five holdings per page load and could go on
  showing the old ones for 15 minutes, so the portfolio's value drew a flat line
  for the time Sage had been closed. Home also refreshes itself while it catches
  up, and opening a short range first no longer leaves a gap behind it.

### Dividends

- When Yahoo already lists a company's next dividend, Sage now uses that
  dividend's gap between ex-date and payment to estimate the others, past and
  forecast. Before, it ignored the next dividend and put every payment 21 days
  after the ex-date until that dividend went ex. As in beta.5, dividends Sage
  added for you move to the corrected date, so past income totals can change.

## [1.0.0-beta.5] - 2026-12-22

Dividend payment dates from Yahoo now follow each company's real schedule instead
of a flat 21 days, and an instance with its own market-data key can switch Yahoo
off entirely.

### Dividends

- Sage reads the real payment date of a payer's latest dividend from Yahoo when
  Yahoo has it, and estimates the others from that payer's own gap between
  ex-date and payment. Yahoo's dividend history has ex-dates only, so until now
  every payment was put 21 days after the ex-date. That is still the fallback
  for a payer whose real date Sage has not seen.
- Dividends Sage added for you move to the corrected date when it changes, so a
  December payment is less likely to be counted in January's tax year. This
  includes past dividends, so income totals for earlier months and years can
  change after upgrading; check any figure you have already used for tax.
- Dividends you entered or imported are never moved, and neither is one you have
  re-dated yourself from this release on. If you changed the date of an
  automatically added dividend in an earlier version, it may move. Set the date
  again and it stays.

### Self-hosting

- `YAHOO_ENABLED=false` switches Yahoo off entirely: no price fallback, no
  company profiles, no news and no analyst ratings, and so no automatic
  acceptance of Yahoo's EU consent form. It needs `MARKET_DATA_PROVIDER` set to
  `eodhd` or `twelvedata`. News leaves the navigation, and Settings → System
  shows Yahoo as off. See `docs/MARKET-DATA.md`, "Running without Yahoo".

### MCP and the Claude plugin

- `get_holdings` gives each position a `weight`, its share of the portfolio's
  market value. It is null when the position has no price, or when the values
  span currencies Sage has no exchange rate for.
- Plugin 0.3.2: the income statement marks the dividends Sage added itself and
  labels estimated withholding tax as an estimate, and the portfolio checkup
  handles having no goal set. Its setup instructions now point to the Agent
  access page in Sage.

## [1.0.0-beta.4] - 2026-12-08

Sage now ships as published Docker images. Self-hosting is a compose file, a
settings file and `docker compose up -d`, on amd64 or arm64, with no clone and
no build, and the deployment docs were rewritten around that.

### Self-hosting

- Published Docker images for amd64 and arm64, from this release on:
  `ghcr.io/bjarkeef/sage-api` and `ghcr.io/bjarkeef/sage-web`, tagged with the
  release version, `latest` and `edge` (main). `deploy/compose.yml` runs them
  with Postgres, so self-hosting no longer needs a clone or a build. Each
  architecture is smoke-tested on native hardware before anything is tagged.
- `NEXT_PUBLIC_SAGE_API_URL` and `NEXT_PUBLIC_LOGO_DEV_TOKEN` are read when the
  web server starts, not when its image is built. Changing either now takes a
  restart instead of `docker compose up -d --build web`, and existing `.env`
  files keep working as they are.
- The API image is about a third of its old size (92 MB compressed, from
  263 MB): it now carries only the API's production dependencies instead of
  every workspace's dev tooling.
- `docker stop` now stops the API at once. It used to ignore SIGTERM and wait
  out Docker's ten-second timeout before being killed.
- `server.json` describes Sage for the MCP Registry, and the API image carries
  the label the registry verifies it by.

### Documentation

- The self-hosting instructions fetch the compose file and settings from the
  release you run, and pin its image version, instead of taking them from
  `main`. New sections on upgrading, the image tags, and changing the database
  password, which has to change in two places and, once the database exists,
  inside Postgres too.
- `docs/MARKET-DATA.md` is now the one place for providers, licensing and
  degraded data; it says that news and analyst ratings always come from Yahoo,
  and that an instance other people use is redistribution.

## [1.0.0-beta.3] - 2026-12-08

Sage learns to talk to AI assistants, gets a public demo you can open without
installing anything, and takes a third pass over the dividend arithmetic
against a real book. The asset page and the overview were rebuilt around the
questions they are opened to answer.

### Ask your portfolio

- Sage now serves a read-only
  [Model Context Protocol](https://modelcontextprotocol.io) endpoint at `/mcp`,
  with tools for holdings, dividend income and payments, performance,
  diversification, your goal and transactions. Create a token under
  Settings → Agent access; access is off until you do. Settings shows the
  `claude mcp add` command that connects Claude Code, and the `sage-portfolio`
  plugin in this repository adds three skills on top: a dividend review, a
  portfolio checkup and a yearly income statement. See
  [`docs/MCP.md`](./docs/MCP.md), including what an assistant's provider gets
  to see.

### A public demo

- [demo.trysage.eu](https://demo.trysage.eu) runs Sage on an invented
  portfolio. `DEMO_MODE=true` serves one shared, read-only account entered
  with a single button: every write and every account-changing sign-in
  endpoint is refused at the server, visitors are rate-limited, and no
  visitor IP addresses are stored. `sage demo reset` builds the portfolio from
  real prices and dividends, and `deploy/demo/` runs it behind Caddy with a
  nightly reset. See "Running a public demo" in
  [`docs/DEPLOYMENT.md`](./docs/DEPLOYMENT.md).

### The overview and the asset page

- The overview leads with an income tape: every payment received, confirmed
  and forecast on one axis, which pans, zooms to a range and focuses a single
  payer, with a year ribbon showing income growing year by year.
- The asset page opens with four answers: what the holding pays, how the
  position is doing, whether to buy more, and what it is. Provider figures
  carry their dates, and a zero or a non-number from a provider is no longer
  shown as a fact.
- The dividends calendar shows three full years ahead, from a schedule that
  grows each anniversary. Forward growth is capped at 10% a year.
- The asset page's yield range states the span it actually covers, instead
  of always claiming five years.
- An account with nothing in it gets one welcome, not four invitations to
  import.
- Pages that scrolled sideways on a phone or tablet no longer do.

### Dividends

- A dividend the broker booked at its ex-date counts once. The reconciler,
  imports and the forecast recognise it, and the auto-added copies it already
  covers are removed. A broker's ex-date a day or two before the provider's,
  or a booking weeks after the estimated pay date, still names the same
  payment.
- The repair for duplicates removes only rows Sage added itself, never a
  broker booking an import adopted.
- The next twelve months count the dividends whose cash lands in them. A
  monthly payer projects twelve payments a year, not sometimes thirteen.
- A fund the provider labels EUR but the broker books in USD gets its
  dividends in USD.
- Reinvested interest, as Snowball records it, is a payment and the buy it
  paid for, so it reads as income and its units carry a cost.

### Numbers

- The time-weighted return counts a dividend at what reached you, net of the
  tax withheld.
- An asset's cost includes its buy fees, as the holdings page already did.
- A holding that split twice states the multiplier it was actually scaled by,
  and a split that could not be checked names its real reason instead of
  always the same one.
- A decimal comma is read as a decimal in every amount field.

### Providers and setup

- Twelve Data is a market data provider: `MARKET_DATA_PROVIDER=twelvedata`
  with `TWELVEDATA_API_KEY`. Requests beyond the plan's per-minute credits
  fall through to Yahoo instead of being sent.
- Every market-data request gives up after thirty seconds instead of hanging a
  refresh, and a custom holding is never sent to the news and ratings
  provider.
- A setting left blank in `.env` takes its default instead of stopping
  startup.
- `AUTH_COOKIE_DOMAIN`, for running the API on a subdomain of the web app's
  host (`sage.example.com` and `api.sage.example.com`). Without it the web app
  cannot see the session cookie the API sets.
- Database tests can run against an existing Postgres server instead of a
  Docker container: set `TEST_POSTGRES_URI` to an admin connection string.

### Changed

- Company logos and news thumbnails are now per-user switches in
  Settings → Privacy, off for every account. If you built with
  `NEXT_PUBLIC_LOGO_DEV_TOKEN`, logos will show initials after upgrading
  until each user turns them on; the variable now only supplies a default key.
- The 400 responses for invalid transactions and import mappings list zod 4
  issues: codes follow zod 4 (an enum miss is `invalid_value`, not
  `invalid_enum_value`) and issues no longer carry `received`. Anything that
  reads the `issues` array should check its codes.

### Fixed

- Fund pages now show the legal type when the provider omits the category.

### Security

- Dependencies updated to clear every critical and high advisory, including
  remote code execution in Next.js image optimization and `use cache` (now
  16.4.6), OAuth sign-in-as-another-user in better-auth (now 1.7.29; Sage
  configures no OAuth provider) and memory exhaustion in zod (now 4.6.7).
  Hono is now 4.13.23. Self-hosters should rebuild their images. The API runs
  migration 0032 on start, which drops the `account.issuer` column that
  better-auth 1.7.0–1.7.2 required and later versions removed.

### Removed

- `NEXT_PUBLIC_NEWS_THUMBNAILS`. Remove it from `.env`; thumbnails are the
  "News thumbnails" switch in Settings → Privacy.

## [1.0.0-beta.2] - 2026-09-16

A walkthrough of a clean install, and a second pass over the numbers against a
real book. If you installed beta.1, this is the release to be on.

### Your first import

- A freshly imported book shows the dividends it has received straight away.
  Before, the first page you opened spent the once-a-day dividend
  reconciliation on an empty book, so an import showed almost no received
  income for a day, and the overview printed a full forward year against that
  as growth.
- The first import sets your display currency to the one most of your book is
  in, and says so. A mixed-currency book with none set used to disagree with
  itself: one page guessed USD, others showed dashes.
- New holdings say "Fetching prices" while their first prices arrive, instead
  of announcing that prices are unavailable.
- Sector and country data heal on their own. A profile that failed to load at
  import, or has gone a week without refreshing, is fetched again in the
  background, so an `Unknown` slice no longer stays forever.
- A broker's interest row now replaces the payment Sage generated for the same
  custom holding and date, instead of landing next to it and counting twice.

### The front page leads with income

- The overview opens with what the book will pay over the next twelve months,
  and every payment it has received or expects on one axis: paid, confirmed and
  estimated, fading as it moves into the future. Portfolio value moved below it.
- The monthly rhythm is a ring against an even-year reference, so a lumpy year
  is something you see.

### Numbers

- Benchmarks are total-return indexes. Comparing a portfolio that includes
  dividends against price-only indexes flattered every book: by 1.4 percentage
  points against the S&P 500 over the year it was measured.
- Trading fees are part of cost basis. They were recorded and never used.
- Realised gains from sales are computed, and total return covers the whole
  life of the book, not only what is still held.
- A reconciled dividend carries withholding tax like an imported one.
- A settled close beats an intraday print from the same session, so the total
  stops moving while the market is shut.
- A chart window no longer opens on a day nothing traded, which had left most
  holdings unpriced on its first point for YTD and 3M.
- A holding whose price history stopped is still counted, at its last price,
  and the page names it and the date. The notice now says when only the chart
  history is old and today's value uses a current price.
- Gains read in both money and percent.

### Removed

- The money-weighted return. Its arithmetic was right, but without a cash
  account it reads moving money between holdings as withdrawals and deposits,
  which can put it far from the time-weighted return for no real reason. It can
  come back if Sage gets a cash model.

### Smaller

- Diversification opens with funds x-rayed into their sectors.
- An invalid query parameter is a 400 error, not a 500.
- Labels on Diversification are no longer clipped to a few characters.

## [1.0.0-beta.1] - 2026-09-10

First public release. Sage was developed in private and its history was
rewritten before publication, so there is no commit-by-commit record from
before this release. The log starts here.

### Portfolio and holdings

- One row per position with daily change, total return, weight and yield,
  sortable in place.
- Custom holdings for instruments no provider covers, priced by you, so a book
  with something unlisted in it still adds up.
- A page per instrument: price history, your position in it, profile,
  fundamentals, dividend history, news and analyst ratings.

### Dividends

- A calendar showing one year at a time, with received and predicted payments in
  the same grid. Payment certainty is encoded in three tones - paid, confirmed,
  estimated - and a date Sage predicted rather than the company declaring is
  marked separately from an amount Sage forecast.
- Analytics: forward twelve-month run rate, per-payer and per-month breakdowns,
  income by year, and dividend growth rates.
- Positions you have since sold stay in the history, because income you actually
  received should not disappear because you exited.
- A total that would span more than one currency renders as a dash rather than a
  figure that is wrong in every currency you might read it as.

### Performance

- Time-weighted return chained daily over the range you pick, annualized past a
  year, beside a money-weighted XIRR.
- Volatility, beta, maximum drawdown, best and worst day, and benchmark lines.
- A reconciliation banner when stored price history disagrees with your own
  transactions, naming the holdings and adjusting nothing.

### Diversification and categories

- Weights by sector, country, region, asset class and currency, on market value
  or on what you paid.
- An X-Ray toggle that looks through funds and ETFs to their underlying
  holdings instead of counting each fund as one line.
- Anything Sage cannot classify goes to an `Unknown` bucket in plain sight
  rather than being spread across the ones it can.

### Getting your book in

- A forgiving CSV importer: it guesses the columns, shows you the parsed rows
  before committing, and lists what it could not read with a reason. Reads
  `$1,241.30`, `1.241,30`, `1 241,30` and `1'241.30` as the same number, and
  flags ambiguous dates rather than guessing.
- Broker transaction words are mapped, with anything left over offered as a
  dropdown rather than a file to go and edit.
- Re-importing an overlapping file is safe: every row carries a hash and the
  ones already recorded are recognised as duplicates.
- A dedicated Snowball Analytics reader, and single-holding entry for a handful
  of positions.

### Corporate actions

- A read-only audit trail of what Sage did with splits and what it declined to
  do, printing its own coverage so a cold price store cannot read as confidence.

### Privacy and self-hosting

- Web app, API and Postgres come up together under one `docker compose up`.
  There is no Sage server.
- Company logos and news thumbnails are off by default, because both would name
  what you hold to a third party. With both unset, nothing does.
- Prices and ECB reference rates are stored in your own database as they arrive,
  so a provider outage leaves you with the last known values and a notice rather
  than an empty app.
- Export your transactions as CSV or everything as JSON at any time, with no
  provider calls involved.
- Account recovery from a shell (`sage reset-password`), because Sage sends no
  email.

### Known limitations

- **Market data is not licensed.** The default price source is an unofficial
  Yahoo client: broad coverage, no key, and it can break without warning - it
  did on 2026-08-09. Official providers are supported, but their free tiers are
  small enough that most setups still fall back.
  See [`docs/MARKET-DATA.md`](./docs/MARKET-DATA.md).
- Sage has no tax-residency model. One dividend tax rate applies to every
  holding.
- There is no offline cache in the installable phone app, deliberately: stale
  figures are worse than none in an app whose value is that its numbers are
  current.
- Sage records and measures; it does not advise. See
  [`docs/DISCLAIMER.md`](./docs/DISCLAIMER.md).

[Unreleased]: https://github.com/bjarkeef/sage/compare/v1.0.0-beta.5...HEAD
[1.0.0-beta.5]: https://github.com/bjarkeef/sage/releases/tag/v1.0.0-beta.5
[1.0.0-beta.4]: https://github.com/bjarkeef/sage/releases/tag/v1.0.0-beta.4
[1.0.0-beta.3]: https://github.com/bjarkeef/sage/releases/tag/v1.0.0-beta.3
[1.0.0-beta.2]: https://github.com/bjarkeef/sage/releases/tag/v1.0.0-beta.2
[1.0.0-beta.1]: https://github.com/bjarkeef/sage/releases/tag/v1.0.0-beta.1
