# What leaves your machine

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/architecture-dark.svg">
    <img alt="Sage architecture: browser, web app, API and Postgres run together inside your machine; symbols go out from the API to Yahoo Finance, EODHD or Twelve Data, and the ECB, company logos are off unless the operator opts in, and fetched prices are stored locally" src="assets/architecture-light.svg" width="880">
  </picture>
</p>

The web app, the API and Postgres come up together on your machine under one
`docker compose up`. Run this way there is no server between you and your book,
so your quantities, cost basis, transactions and account never leave that box.
A few kinds of request do leave it, and it's worth knowing exactly which.

**Symbols and date ranges go to a market-data provider.** The API sends a
ticker and asks for a quote, a range of daily bars, a dividend history, a
company profile, news or analyst ratings, and the answer comes back. Nothing
about your position travels with it, since the provider can't tell one share
from a thousand. The provider does see, from your server's address, which
symbols that server asks about, and those are the symbols you hold.
[Market data](./MARKET-DATA.md) says which provider gets which request. The ECB is
sent nothing at all: Sage downloads whole reference-rate files and picks what
it needs locally.

**Company logos would name what you hold, so they are off.** Fetching a logo
means asking a third party for a named company, from your browser, at your
address; do that for every row and the requests are your holdings list. Sage
draws ticker initials instead, and asks nobody. Each user can turn real logos
on through `img.logo.dev` under Settings → Privacy, which is a deliberate trade
rather than a default. Logos need a logo.dev publishable key: either one
entered there, or a default the operator builds in with
`NEXT_PUBLIC_LOGO_DEV_TOKEN`. That variable only supplies the key; it does not
turn logos on for anyone. The README's screenshots show the default, initials.

**News thumbnails are off for the same reason.** A story's image lives on the
publisher's server, so loading one is a request from your browser, at your
address, made without you clicking anything — down a feed scoped to what you
own. Sage renders the headlines and skips the pictures unless you turn
thumbnails on under Settings → Privacy. Following a headline still goes to the
publisher, but that is a choice you make.

Beyond the market-data lookups above, those two switches are the only things
in Sage that can tell a third party what you hold. Both start off for every
account, and with both off, nothing else does.

Prices and ECB reference rates are stored in your database as they arrive,
which is why the app still has something to show when a provider is
unreachable.

**AI assistants are opt-in too.** The read-only `/mcp` endpoint answers nothing
until you create a token, and whatever an assistant reads goes to the company
that runs it. [`MCP.md`](./MCP.md) covers that before you connect one.
