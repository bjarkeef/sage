<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/banner-dark.svg">
    <img alt="Sage — your portfolio, your server, your data" src="docs/assets/banner-light.svg" width="640">
  </picture>
</p>

<p align="center">
  <b>A self-hosted dividend and portfolio tracker that keeps your book on your own server.</b><br>
  Dividend-first, privacy by default, and readable by your AI assistant over MCP.
</p>

<p align="center">
  <a href="https://demo.trysage.eu"><b>Try the live demo</b></a> ·
  <a href="#quick-start">Self-host it</a> ·
  <a href="#ask-your-portfolio">Ask it from Claude</a> ·
  <a href="#how-its-built">How it's built</a>
</p>

<p align="center">
  <a href="https://github.com/bjarkeef/sage/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/bjarkeef/sage/actions/workflows/ci.yml/badge.svg?branch=main"></a>
  <a href="https://github.com/bjarkeef/sage/actions/workflows/e2e.yml"><img alt="E2E" src="https://github.com/bjarkeef/sage/actions/workflows/e2e.yml/badge.svg?branch=main"></a>
  <a href="https://github.com/bjarkeef/sage/actions/workflows/self-host-smoke.yml"><img alt="Self-host smoke" src="https://github.com/bjarkeef/sage/actions/workflows/self-host-smoke.yml/badge.svg?branch=main"></a>
  <a href="https://github.com/bjarkeef/sage/releases"><img alt="Latest release" src="https://img.shields.io/github/v/release/bjarkeef/sage?include_prereleases&color=3d6a4d"></a>
  <a href="./LICENSE"><img alt="License: AGPL-3.0-only" src="https://img.shields.io/badge/license-AGPL--3.0--only-3d6a4d"></a>
  <a href="https://demo.trysage.eu"><img alt="Live demo" src="https://img.shields.io/website?url=https%3A%2F%2Fdemo.trysage.eu&label=live%20demo&up_message=online&down_message=offline"></a>
</p>

<p align="center">
  <a href="https://demo.trysage.eu"><img alt="The Sage overview page: forward twelve-month income over a stream of every dividend paid and expected, shaded by how certain each one is" src="docs/assets/shot-overview.png" width="880"></a>
</p>

Most portfolio trackers are somebody else's SaaS, and they ask for your whole
financial life in exchange for a chart. Sage runs on your own machine instead:
one `docker compose up`, and your holdings, cost basis and transactions live in
your own Postgres. It leads with what a dividend investor actually watches, the
income the book pays over the next twelve months, and measures performance the
way it should be measured.

**Status:** public beta, `v1.0.0-beta.4`. Every feature below is built and in
daily use on the maintainer's own instance. Beta means the shape is settled and
the arithmetic is tested, not that nothing will change.

## Highlights

- **Dividends first.** Forward twelve-month income, a three-year calendar of
  received, declared and forecast payments, per-payer and per-month analytics,
  and dividend growth rates.
- **Honest performance.** Time-weighted return chained daily, volatility,
  drawdown, and total-return benchmarks, so deposits don't read as skill and
  the index isn't flattered by leaving out its dividends.
- **Diversification with X-Ray.** Weights by sector, country, asset class and
  currency, looking through funds and ETFs to what they hold.
- **Imports that forgive broker CSVs.** Column guessing, any thousands or decimal
  separator, ambiguous dates flagged rather than guessed, and duplicate-safe re-imports.
- **Private by default.** Nothing that could name your holdings leaves your
  server unless you switch it on. [What leaves your machine](./docs/PRIVACY.md).
- **Ask your portfolio.** A read-only MCP endpoint and a Claude Code plugin let
  an AI assistant answer questions from your own numbers.
- **Multi-currency, and exact.** Money is decimal arithmetic end to end, with
  ECB reference rates, and a total that would mix currencies says so instead
  of printing a wrong figure.

## Try the live demo

**[demo.trysage.eu](https://demo.trysage.eu)** runs Sage with an
invented European dividend portfolio that started in January 2022. One click
lets you in, no account or password. It is read-only (the server refuses every
write, not just the UI), resets every night, and stores no visitor IP
addresses. The holdings are fictional, and nothing on it is financial advice.

## Quick start

### Self-host with Docker Compose

Published images for amd64 and arm64, no clone or build. Set `v` to the
newest version on the [releases page](https://github.com/bjarkeef/sage/releases);
the compose file, the settings and the images all come from that release:

```bash
mkdir sage && cd sage
v=1.0.0-beta.4
curl -fsSLO "https://raw.githubusercontent.com/bjarkeef/sage/v$v/deploy/compose.yml"
curl -fsSL "https://raw.githubusercontent.com/bjarkeef/sage/v$v/.env.example" -o .env
echo "SAGE_VERSION=$v" >> .env
# set BETTER_AUTH_SECRET in .env: openssl rand -hex 32
docker compose up -d
```

Or from source: clone the repository, `cp .env.example .env`, set the secret,
and `docker compose up -d --build`.

Open http://localhost:3000, create your account, then set
`ALLOW_SIGNUP=false` in `.env` and run `docker compose up -d` again to keep the
instance to yourself. Upgrades, the database password, phone access, backups
and running on a rented server: [`docs/DEPLOYMENT.md`](./docs/DEPLOYMENT.md).

Forgotten your password? Sage sends no email, so recovery runs from a shell:
`docker compose exec -it api sage reset-password`. See
[account recovery](./docs/DEPLOYMENT.md#account-recovery).

### Development

```bash
corepack enable   # use the pinned pnpm version
pnpm install
cp apps/api/.env.example apps/api/.env   # set BETTER_AUTH_SECRET

pnpm dev          # Postgres (Docker) + API on :3001 + web on :3000
pnpm check        # lint + typecheck + format check
pnpm test         # unit + integration (testcontainers for the database)
```

[`CONTRIBUTING.md`](./CONTRIBUTING.md) has the rest, including how to sign in
to a dev instance without a password.

## What you get

### Dividends

The overview leads with what the book pays over the next twelve months, over a
stream of every payment it has made and expects: solid where the money has
landed, lighter where a payment is merely declared, lighter still where Sage is
forecasting it. Your balance is on that page too, as the supporting figure it
is for a dividend account.

The calendar shows one year at a time, received and predicted payments in the
same grid, and runs three years ahead assuming today's holdings and each
dividend growing at its own recent rate, capped at 10% a year
([why the cap](./docs/PROJECTIONS.md)). Positions you've sold stay in the
history, because income you received shouldn't vanish when you exit.

<p align="center">
  <img alt="The dividends calendar: one year of received and predicted payments" src="docs/assets/shot-dividends-calendar.png" width="880">
</p>

<details>
<summary>Dividend analytics</summary>
<p align="center">
  <img alt="Dividend analytics: forward income, growth and per-payer breakdown" src="docs/assets/shot-dividends-analytics.png" width="880">
</p>
</details>

### Performance

Time-weighted return, chained daily over the range you pick and annualized
past a year, so a deposit made in the middle of a good month doesn't read as
skill. Then volatility, maximum drawdown, best and worst day, and a benchmark
line. Benchmarks are total-return series, not price indices, so the comparison
isn't quietly flattered by the dividends the index paid.

<p align="center">
  <img alt="The performance page: return over time against a benchmark, with risk metrics" src="docs/assets/shot-performance.png" width="880">
</p>

### Diversification

Weights by sector, country, asset class and currency, on market value or cost.
An X-Ray toggle looks through funds and ETFs to their underlying holdings.
Whatever Sage can't classify goes into an `Unknown` bucket in plain sight,
rather than being spread across the ones it can.

<p align="center">
  <img alt="The diversification page: portfolio weights broken down by sector and other dimensions" src="docs/assets/shot-diversification.png" width="880">
</p>

### Holdings and asset pages

One row per position with its daily change, total return and share of the
book. Each instrument gets a page with its price history, your cost basis,
yield on cost and forward income, plus profile, fundamentals, dividend
history, news and analyst ratings. Instruments no provider covers can be
entered as custom holdings and priced by you.

<p align="center">
  <img alt="An asset page: price history and your position in it — cost basis, market value, yield on cost and forward income" src="docs/assets/shot-asset.png" width="880">
</p>

<details>
<summary>Holdings, goal and mobile</summary>
<p align="center">
  <img alt="The holdings page: one row per position with daily change, return and weight" src="docs/assets/shot-holdings.png" width="880">
</p>
<p align="center">
  <img alt="The goal page: forward projection from your own assumptions" src="docs/assets/shot-goal.png" width="880">
</p>
<p align="center">
  <img alt="The Sage overview page on a phone: the income figure and payment stream, with a bottom tab bar" src="docs/assets/shot-overview-mobile.png" width="240">
</p>
</details>

### Getting your book in

Export a CSV from your broker and drop it on the import page. Sage guesses the
columns, lets you correct them and preview the rows, and lists anything it
can't read with a reason. `$1,241.30`, `1.241,30`, `1 241,30` and `1'241.30`
all read as the same number, and re-importing an overlapping file is safe
because every row is hashed. Snowball Analytics exports have their own reader.
The conventions worth knowing are in [`docs/IMPORTING.md`](./docs/IMPORTING.md).

### And the rest

A goal page that runs your own assumptions forward and says plainly that the
result is arithmetic, not a forecast. It works on a phone and installs to your
home screen. There is deliberately no offline cache, because stale figures are
worse than none in an app whose value is that its numbers are current.
**Settings → Your data** exports your transactions as CSV, or everything you've
entered as JSON, at any time.

## Ask your portfolio

Sage speaks the [Model Context Protocol](https://modelcontextprotocol.io), so
Claude and other AI assistants can answer questions from your own book: "what
did I earn in dividends last quarter?", "how concentrated is my income?", "am I
beating MSCI World this year?". Create a read-only token under **Settings →
Agent access**. Sage shows the `claude mcp add` command that connects Claude
Code to it, and the plugin adds skills on top:

```text
/plugin install sage-portfolio --marketplace bjarkeef/sage
```

(On Claude Code older than 2.1.275, run `/plugin marketplace add bjarkeef/sage`
first, then `/plugin install sage-portfolio@sage`.)

The skills are a dividend review, a portfolio checkup and
a yearly income statement. Seven tools cover holdings, dividend income and
payments, performance, diversification, your goal and the ledger, computed by
the same code as the web app. Access is off until you create a token, and no
tool can change your data. What an assistant reads does go to the company that
runs it, so [`docs/MCP.md`](./docs/MCP.md) covers that, and other clients,
before you connect one.

## How it's built

```mermaid
flowchart LR
  subgraph host["Your server · docker compose"]
    web["apps/web<br/>Next.js 16 · React 19"]
    api["apps/api<br/>Hono · better-auth"]
    core["packages/core<br/>portfolio math · decimal.js"]
    providers["packages/providers<br/>market-data adapters"]
    db[("Postgres 16<br/>Drizzle ORM")]
    api --> core
    api --> providers
    api --> db
  end
  browser["Browser / PWA"] --> web
  browser -- "REST" --> api
  agent["Claude or any MCP client"] -- "read-only token · /mcp" --> api
  providers -- "symbols and dates only" --> market["Price, dividend and FX sources"]
```

| Layer     | What                                                                                       |
| --------- | ------------------------------------------------------------------------------------------ |
| Web       | Next.js 16 (App Router), React 19, TanStack Query, Tailwind CSS 4, a shared `@sage/ui` kit |
| Charts    | TradingView Lightweight Charts for time series, Recharts for analytics                     |
| API       | Hono on Node 22, better-auth sessions, Zod validation, an MCP server on `/mcp`             |
| Data      | PostgreSQL 16 with Drizzle ORM and versioned SQL migrations                                |
| Core      | Pure TypeScript portfolio, dividend and return maths on `decimal.js`, no I/O               |
| Providers | Pluggable adapters behind one interface: Yahoo, EODHD, Twelve Data, ECB rates              |
| Tooling   | pnpm workspaces, Turborepo, Vitest, Playwright, ESLint, Prettier                           |
| Ship      | Multi-arch images on GHCR, Docker Compose, and Caddy with a systemd timer for the demo     |

```text
apps/api            Hono API, auth, importers, MCP server, `sage` CLI
apps/web            Next.js app
packages/core       portfolio, dividend and performance maths (no I/O)
packages/providers  market-data adapters behind a shared interface
packages/ui         design-system primitives (see packages/ui/DESIGN.md)
plugins/sage        Claude Code plugin: three skills
deploy/compose.yml  self-hosting from the published images
deploy/demo         the public demo: Caddy, nightly reset, setup script
e2e                 Playwright journeys against a real API and database
```

A few decisions worth reading the code for:

- **The server enforces the rules, not the UI.** Demo mode refuses every write
  and every account-changing auth endpoint with an allowlist at the API, so
  endpoints a dependency adds later are refused too.
- **Tests run against real SQL.** About 2,700 tests across the monorepo. The
  money and dividend logic is only meaningfully tested against Postgres, so
  each suite gets a copy-on-write clone of a migrated template database in
  about 46 ms instead of a two-second container.
- **CI guards the promises the README makes.** Besides lint, types and tests,
  one workflow builds the Docker images and waits for every service to be
  healthy, one drives real user journeys in a browser, and scheduled ones
  check the price provider and the public demo.
- **Prices are stored as they arrive**, so a provider outage leaves the last
  known values and a notice, not an empty app.

## Market data

Sage has no licensed market-data feed. By default it reads prices through an
unofficial Yahoo client: broad coverage, no key, and it can break without
warning. It did on 2026-08-09, when an upstream change blanked every price in
the app. Official providers (EODHD, Twelve Data) are supported, but their free
tiers are small enough that most setups still fall back to the unofficial
path. `YAHOO_ENABLED=false` turns Yahoo off entirely for a setup with a key
that covers what you hold. **Read [`docs/MARKET-DATA.md`](./docs/MARKET-DATA.md)
before you rely on it**, and before you open an instance to anyone but
yourself. Sage is not affiliated with Yahoo.

## Contributing

Issues and pull requests are welcome. Start with
[`CONTRIBUTING.md`](./CONTRIBUTING.md), and look for issues labelled
[`good first issue`](https://github.com/bjarkeef/sage/labels/good%20first%20issue).
Security reports go through [`SECURITY.md`](./SECURITY.md), not a public issue.

## Disclaimer

Sage is a record-keeping and measurement tool. It does not tell you what to
buy, sell, or hold, and nothing it displays is a recommendation. Figures come
from third-party providers and may be stale, delayed, or missing, so
reconcile against your broker before acting on anything here.

**It is not financial, investment, tax, or legal advice.** Full text:
[`docs/DISCLAIMER.md`](./docs/DISCLAIMER.md).

## Acknowledgements

Charts: [TradingView Lightweight Charts](https://github.com/tradingview/lightweight-charts)
for portfolio and performance time series, and [Recharts](https://recharts.org/)
for dividend and goal analytics. Why both stay:
[`docs/CHARTS.md`](./docs/CHARTS.md).

## License

Copyright (C) 2026 Elunor (CVR no. 46462041)

Licensed under [AGPL-3.0-only](./LICENSE): you're free to run, study, modify
and share Sage, and if you host a modified version for other people you have
to publish your changes. External contributions also require a signed
[Contributor License Agreement](./CLA.md). See
[`CONTRIBUTING.md`](./CONTRIBUTING.md) for what that does and why.
