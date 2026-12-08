# Market data

Sage does not have a licensed market-data feed. This document sets out exactly
what it uses instead, what that costs you, and what you see when it fails.

What it has instead is a default that works and some official alternatives
whose free tiers are small. Being straight about that is the point of this
document.

**The default is Yahoo, and it is unofficial.** With no API key set, Sage reads
prices through [`yahoo-finance2`](https://github.com/gadicc/node-yahoo-finance2),
an unofficial client for endpoints Yahoo does not publish as a public API. It has
broad coverage and costs nothing, and it can break without warning — it did on
2026-08-09, when an upstream change blanked every price in the app. Yahoo's terms
of service govern what you may do with that data; personal self-hosting is the
case Sage is built for, and if you have anything commercial in mind you should
read those terms yourself rather than take this document's word for it.

Sage is not affiliated with, endorsed by or sponsored by Yahoo. "Yahoo" names
the source of the data, nothing more.

## The providers

| `MARKET_DATA_PROVIDER`                                   | Key                  | Free tier                 | Official?                  |
| -------------------------------------------------------- | -------------------- | ------------------------- | -------------------------- |
| `yahoo` (default)                                        | none                 | no published limit        | **No** — unofficial client |
| `eodhd` ([pricing](https://eodhd.com/pricing))           | `EODHD_API_TOKEN`    | 20 API calls/day          | Yes                        |
| `twelvedata` ([pricing](https://twelvedata.com/pricing)) | `TWELVEDATA_API_KEY` | 8 credits/minute, 800/day | Yes                        |
| ECB (FX, not configurable)                               | none                 | unrationed                | Yes                        |

The API refuses to start with `eodhd` or `twelvedata` and no key for it.

**A non-Yahoo primary falls back to Yahoo** for any symbol it cannot serve: a
coverage gap, a plan that does not include the exchange, or an exhausted quota.
That is what makes a free tier usable at all. Twenty calls a day does not cover
the first load of a thirty-holding portfolio, because each symbol needs its own
quote. The honest consequence is that **a free-tier setup still leans on the
unofficial path**, and adding a key does not by itself change that. Only a paid
plan with enough call volume and the exchanges you hold does.

**Some data comes only from Yahoo.** News and analyst ratings on the asset
page are read from Yahoo whatever the provider; neither EODHD nor Twelve Data
is used for them. Company profiles (sector, country, market cap, P/E, beta, ETF
composition) come from `ENRICHMENT_PROVIDER`, below. To stop all of it, see
[Running without Yahoo](#running-without-yahoo).

### EODHD

EODHD **weights its endpoints**: an end-of-day price costs 1 call, news 5, and
fundamentals 10. On the **free** tier the fundamentals endpoint is paywalled
outright rather than merely expensive — it answers 403 — so company profile
data does not come from a free EODHD key at all. Sage degrades around this
rather than failing: it only reaches for fundamentals when a dividend row omits
its currency, and a 403 there cannot lose otherwise-good dividend data.

### Twelve Data

Set `MARKET_DATA_PROVIDER=twelvedata`, `TWELVEDATA_API_KEY`, and
`TWELVEDATA_CREDITS_PER_MINUTE` to your plan's per-minute credits (free 8,
Grow 55, Pro and Venture 610). Sage never sends more than that in a minute:
once the minute's credits are spent, requests go straight to Yahoo instead of
queueing.

**What a key covers depends on its plan.** Checked against the live API on
2026-09-16; Twelve Data's own [pricing](https://twelvedata.com/pricing) is the
authority.

| Data                                                                      | Individual plan needed | Business plan needed |
| ------------------------------------------------------------------------- | ---------------------- | -------------------- |
| US quotes and daily history                                               | Basic (free)           | Venture              |
| Dividends, company profile                                                | Grow                   | Venture              |
| Germany, London, Euronext (Paris, Amsterdam, Brussels, Lisbon), Toronto   | Grow                   | Venture              |
| Copenhagen, Stockholm, Oslo, Helsinki, Milan, Madrid, SIX, ASX, Hong Kong | Pro                    | Venture              |

Anything your plan does not include is served by Yahoo, silently and by design:
the degraded-prices notice does not report it, because a plan declining an
exchange is not an outage. A free key on a mostly European portfolio therefore
still leans almost entirely on the unofficial path.

Market cap, P/E, beta, dividend yield and ETF composition are not read from
Twelve Data; with `ENRICHMENT_PROVIDER=yahoo` they come from Yahoo as before.

### Enrichment

`ENRICHMENT_PROVIDER` fills in sector, country, the real company name,
fundamentals and ETF composition. It accepts `yahoo` (the default) or `none`;
any other value, `eodhd` included, stops the API from starting. Keep `yahoo`
when prices come from EODHD or Twelve Data: it fills what those providers do
not serve. With `none`, Diversification reads `Unknown` for sector, country and
region on every holding.

`MARKET_DATA_PROVIDER=alphavantage` is also rejected at startup. That adapter
was removed in August 2026: its free tier of 5 calls a minute could not survive
a cold portfolio load.

### Running without Yahoo

Set `YAHOO_ENABLED=false` and Sage never contacts Yahoo: no prices, no
fallback, no profiles, no news and no analyst ratings. That also means it never
submits Yahoo's EU consent form, which `yahoo-finance2` otherwise accepts on
your server's behalf to get a session cookie. Use it when you hold a key whose
plan covers what you hold and want nothing in the instance to come from the
unofficial path.

It needs `MARKET_DATA_PROVIDER=eodhd` or `twelvedata` with a key; the API
refuses to start with Yahoo switched off and nothing to replace it. What
changes:

| Without Yahoo                  | What you see                                                                     |
| ------------------------------ | -------------------------------------------------------------------------------- |
| A symbol your plan can't serve | No price for that holding, instead of a silent fallback                          |
| Dividends                      | From your provider, then EODHD if `EODHD_API_TOKEN` is set                       |
| Company profiles               | `ENRICHMENT_PROVIDER` defaults to `none`; setting it to `yahoo` refuses to start |
| News and analyst ratings       | Off: News leaves the navigation, and the asset page shows neither                |

**Settings → System** lists Yahoo as `off`. `sage demo reset` refuses to run,
because the demo's seed data comes from Yahoo.

## Licensing

**Twelve Data's individual plans** are for personal, internal, non-commercial
use. Running Sage for yourself on your own key fits that. Showing the data to
other people needs a business plan; the Venture plan is the one that grants
external display.

**An instance other people can use is redistribution.** Running Sage for
yourself is personal use. Opening it to anyone else, whether a public instance,
a hosted service, or accounts for friends, shows them data that Yahoo's terms
(and the free tiers above) do not license you to pass on, and that is true
whether or not you charge for it. An instance like that needs a provider whose
licence covers display to other people. The project's own public demo avoids
the question by never calling a provider while visitors use it: it serves
prices stored by a nightly reset, and shows no news or analyst ratings
([Running a public demo](./DEPLOYMENT.md#running-a-public-demo)).

## What you see when data is unavailable

Prices are stored in your own Postgres as they arrive, so an outage or an
exhausted quota **does not empty the app**:

| Situation                               | What you see                                                        |
| --------------------------------------- | ------------------------------------------------------------------- |
| Provider down, prices previously stored | Last known values, plus a notice naming the age and cause           |
| Provider down, symbol never fetched     | Unavailable for that holding only                                   |
| Quota exhausted on the primary          | Fallback to Yahoo, usually invisible (unless `YAHOO_ENABLED=false`) |
| Every provider failing                  | Stored values everywhere, one instance-wide notice                  |
| FX unreachable                          | Unaffected — ECB rates are stored locally and refresh independently |

A notice reads like "Prices last updated 2 days ago — EODHD has spent its daily
allowance". **Settings → System** reports each provider's live state, the
reason for the last failure, and how old the stored prices are.

Refresh costs after the first load are modest: a quote is refetched at most
once per symbol every 15 minutes and daily bars once every 24 hours. History
backfill runs at most 5 fetches at once, and dividend sync checks at most 5
symbols per trigger, each at most once a day.

## Region comes from the country name

Diversification's region breakdown is derived from a two-letter country code.
Yahoo and Twelve Data report a country name, which Sage maps to a code from a
table of the names those providers actually return; a name it does not
recognise stays `Unknown` rather than guessing, because a wrong region is worse
than an absent one.
