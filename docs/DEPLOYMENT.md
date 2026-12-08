# Self-hosting Sage

Sage runs as three containers under Docker Compose: Postgres, the API on port
3001 and the web app on port 3000. This document covers installing it,
reaching it from other devices, keeping it safe, upgrading, recovery and
backups. The README's [quick start](../README.md#quick-start) is the short
version of the first section.

## Install

### From the published images (no clone, no build)

Every release from 1.0.0-beta.4 on is built for amd64 and arm64 (a Raspberry
Pi 4 or 5 on a 64-bit OS, an Apple Silicon Mac, an ARM VPS) and published to
GitHub Container Registry as `ghcr.io/bjarkeef/sage-api` and
`ghcr.io/bjarkeef/sage-web`. Earlier releases have no images; run those from
source. `deploy/compose.yml` runs the images with Postgres.

Pick the newest version on the
[releases page](https://github.com/bjarkeef/sage/releases), and fetch the
compose file and the example settings from that same release, so the three
always match:

```bash
mkdir sage && cd sage
v=1.0.0-beta.4   # the release to run
curl -fsSLO "https://raw.githubusercontent.com/bjarkeef/sage/v$v/deploy/compose.yml"
curl -fsSL "https://raw.githubusercontent.com/bjarkeef/sage/v$v/.env.example" -o .env
echo "SAGE_VERSION=$v" >> .env
sed -i "s|^BETTER_AUTH_SECRET=.*|BETTER_AUTH_SECRET=$(openssl rand -hex 32)|" .env
docker compose up -d
# open http://localhost:3000 → create your account
# then set ALLOW_SIGNUP=false in .env and run `docker compose up -d` again
```

(On macOS, `sed -i ''` instead of `sed -i`, or open `.env` in an editor.)
Docker Compose finds `compose.yml` in the current directory by itself, so
every `docker compose` command elsewhere in this document, from account
recovery to backups, works unchanged from this directory.

Before running it anywhere but your own machine, read
[the database password](#the-database-password) and
[on a rented server](#on-a-rented-server-the-urls-are-not-what-protects-you).

**Image tags.** `SAGE_VERSION` in `.env` picks the image:

| Tag                      | What it is                                                                              |
| ------------------------ | --------------------------------------------------------------------------------------- |
| `1.0.0-beta.4` and so on | One release, never moved. What the commands above use.                                  |
| `latest` (if unset)      | The release that was tagged most recently, pre-releases included while Sage is in beta. |
| `edge`                   | The tip of `main`: unreleased, for testing only.                                        |
| `sha-<commit>`           | One build of one commit.                                                                |

Prefer a version. `latest` follows whichever release tag was pushed last, so a
fix released for an older line would move it backwards, and it changes under
you on the next `docker compose pull`. Each image is built and smoke-tested on
its own architecture before it is tagged (`.github/workflows/docker.yml`): the
stack starts from `deploy/compose.yml`, signs up a user, runs the recovery CLI,
and checks the containers run as an unprivileged user and stop cleanly. A
release whose build or smoke test fails publishes nothing, so a version on the
releases page without images is possible; if a pull fails, check the version on the
[`sage-api`](https://github.com/bjarkeef/sage/pkgs/container/sage-api) and
[`sage-web`](https://github.com/bjarkeef/sage/pkgs/container/sage-web) package
pages.

### Upgrading

Take a [backup](#backup-and-restore) first. Migrations only move forward, so
going back to an older image after a newer one has started is not supported.
Then fetch the new release's compose file, point `SAGE_VERSION` at it, pull and
restart; the API applies any new migrations as it starts:

```bash
v=1.0.0-beta.5   # the release to move to
curl -fsSLO "https://raw.githubusercontent.com/bjarkeef/sage/v$v/deploy/compose.yml"
sed -i "s|^SAGE_VERSION=.*|SAGE_VERSION=$v|" .env
docker compose pull
docker compose up -d
```

Read the release's [changelog](../CHANGELOG.md) entry for new settings; your
`.env` keeps working as it is, and the new `.env.example` shows what was added.

### From source

```bash
git clone https://github.com/bjarkeef/sage && cd sage
git checkout v1.0.0-beta.4    # or stay on main for unreleased work
cp .env.example .env          # set BETTER_AUTH_SECRET: openssl rand -hex 32
docker compose up -d --build
# open http://localhost:3000 → create your account
# then set ALLOW_SIGNUP=false in .env and run `docker compose up -d` again
```

The root `docker-compose.yml` is the same stack as `deploy/compose.yml`, built
from your checkout instead of pulled, and `SAGE_VERSION` does nothing there. A
test (`apps/api/src/compose.test.ts`) keeps the two in step. To upgrade, check
out the newer tag and run `docker compose up -d --build`.

### URLs

Set real values when not on localhost:

- `AUTH_BASE_URL` — public URL of the API (cookies / better-auth)
- `WEB_ORIGIN` — public URL of the web app (CORS + trusted origins); several
  may be given, comma-separated
- `NEXT_PUBLIC_SAGE_API_URL` — browser-reachable API URL
- `SAGE_API_URL` — server-side API URL (Docker network name is fine)

All four take effect on restart (`docker compose up -d` after editing `.env`),
with no rebuild: the web server reads `NEXT_PUBLIC_SAGE_API_URL` when it starts
and hands it to the browser as `/runtime-config.js`, which is what lets one
published image run at any address. To see what a browser is being told:

```bash
curl http://localhost:3000/runtime-config.js
```

With the web app and the API on sibling subdomains (`sage.example.com` and
`api.sage.example.com`), also set `AUTH_COOKIE_DOMAIN` to the web host so the
web app can see the session cookie. Leave it unset when both are on one host,
whatever the ports.

Company logos and news thumbnails are not env vars: each user turns them on in
Settings → Privacy, and both start off. `NEXT_PUBLIC_LOGO_DEV_TOKEN` only
supplies a default logo.dev key for users who turn logos on; like the API URL,
it is read at start. Market-data settings (`MARKET_DATA_PROVIDER` and its
keys) are in [MARKET-DATA.md](./MARKET-DATA.md).

### The database password

The shipped `.env.example` uses `sage` as the Postgres password. Postgres is
published on `127.0.0.1` only, so on your own machine that password guards
nothing a local user could not reach anyway; on any shared or internet-facing
host, change it.

The password lives in two lines of `.env`, and both must change together:
`POSTGRES_PASSWORD`, which creates the database user, and `DATABASE_URL`,
which the API connects with. A hex password needs no escaping in the URL.

**Before the first `docker compose up`**, edit both:

```bash
pw=$(openssl rand -hex 24)
sed -i -e "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$pw|" \
  -e "s|^DATABASE_URL=.*|DATABASE_URL=postgres://sage:$pw@db:5432/sage|" .env
```

**After it**, editing `.env` alone does not work: Postgres reads
`POSTGRES_PASSWORD` only when it creates its data volume, so the old password
stays in force and the API fails to connect. Change it inside the database
first, then in `.env`, then restart the API:

```bash
pw=$(openssl rand -hex 24)
docker compose exec db psql -U sage -d sage -c "alter user sage password '$pw';"
sed -i -e "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$pw|" \
  -e "s|^DATABASE_URL=.*|DATABASE_URL=postgres://sage:$pw@db:5432/sage|" .env
docker compose up -d
```

If you changed `POSTGRES_USER` or `POSTGRES_DB`, use your values in place of
`sage` throughout.

## Always-on, and reaching it from your phone

Sage on a laptop you close is Sage you will stop using. The stack is built to be
left running: every service carries `restart: unless-stopped`, so a reboot or a
crashed container brings it back without anyone visiting the box. (A deliberate
`docker compose stop` still stays stopped — that is the difference from
`always`.) On Windows or macOS this means Docker Desktop needs "start on login"
set, or nothing comes back at all.

**Phone access is a URL problem, not a data problem.** There is one database. A
phone pointed at the same instance sees the same book as the desktop, live —
nothing syncs because there is only ever one copy. What trips people up is that
three of the four [URLs](#urls) are consumed **by the browser**, so `localhost`
means the phone itself:

| Variable                   | Must be                                    |
| -------------------------- | ------------------------------------------ |
| `AUTH_BASE_URL`            | the address the phone will type, port 3001 |
| `WEB_ORIGIN`               | the address the phone will type, port 3000 |
| `NEXT_PUBLIC_SAGE_API_URL` | the address the phone will type, port 3001 |
| `SAGE_API_URL`             | stays `http://api:3001` — server-side only |

Miss `AUTH_BASE_URL` and everything loads until you try to sign in.

**On your own network**, use the host's LAN address:

```bash
AUTH_BASE_URL=http://192.168.1.10:3001
WEB_ORIGIN=http://192.168.1.10:3000
NEXT_PUBLIC_SAGE_API_URL=http://192.168.1.10:3001
```

Then open it on the phone and use "Add to home screen" — the manifest makes it
install as an app rather than a bookmark. Works at home only, and an active VPN
on either device will usually break the route.

**From anywhere**, the least-effort option that does not put your portfolio on
the public internet is a private overlay network — [Tailscale](https://tailscale.com)
or equivalent. Install it on the host and the phone, use the host's overlay
address in the three variables above, and Sage is reachable on mobile data with
no port forwarding, no dynamic DNS, and no certificate to renew.

### On a rented server, the URLs are not what protects you

Everything above assumes a machine on a network you trust — a NAS, a homelab
box, a laptop. **On a VPS with a public IP, following it unchanged puts your
complete financial position on the public internet.**

The trap is that the four variables look like they control access, and they do
not. They tell the _browser_ where to send requests. What decides who can reach
Sage is the `ports:` mapping, and the shipped Compose file publishes on
`0.0.0.0`:

```yaml
ports:
  - "3000:3000" # every interface, including the public one
```

That is deliberate — it is what makes the LAN address work from a phone — and
it is exactly wrong on a rented server. Setting the three URLs to a Tailscale
address does **not** undo it: the overlay address is what your phone talks to,
while `http://<public-ip>:3000` keeps answering anyone who asks.

Bind the published ports to the overlay interface instead. Put this in
`compose.override.yml` next to `compose.yml` (or `docker-compose.override.yml`
next to `docker-compose.yml` for a source install), substituting the host's
Tailscale address (`tailscale ip -4`):

```yaml
services:
  web:
    ports: !override
      - "100.101.102.103:3000:3000"
  api:
    ports: !override
      - "100.101.102.103:3001:3001"
```

`!override` is required and easy to miss. Compose _appends_ port lists when
merging an override file, so a plain `ports:` leaves the original `0.0.0.0`
binding in place alongside the new one and changes nothing about your exposure.
The same footgun is documented against `POSTGRES_PORT` in the root
`docker-compose.yml`.

Verify from somewhere other than the box — a refused connection is the goal:

```bash
curl --connect-timeout 5 http://<public-ip>:3000   # must fail
curl --connect-timeout 5 http://<public-ip>:3001   # must fail
curl http://<tailscale-ip>:3000                    # must answer
```

Add a firewall as the second layer, because a Compose file is one careless edit
away from republishing. On Hetzner, prefer a Cloud Firewall in their console —
it sits in front of the machine, so a misconfigured container cannot escape it.
On the box itself, `ufw` is often _inactive_ by default; check rather than
assume, and note that Docker publishes ports by writing its own iptables rules,
which bypass `ufw` unless you have specifically configured otherwise.

**The signup window matters more here.** The instruction to set
`ALLOW_SIGNUP=false` in the same sitting as your first account is a minute of
exposure on a home LAN. On a public IP it is a minute in which anyone scanning
the address space can claim your instance. On a rented server, bind the ports
privately _before_ the first `docker compose up`, not after.

**Exposing it publicly on purpose is a different job.** You need a reverse proxy
terminating TLS and the same three URLs on `https://`. Do not skip the TLS part:
these are session cookies for an application holding your complete financial
position, and on plain HTTP over a network you do not control they are readable
in transit. Keep Postgres bound to loopback either way — the shipped compose
does, and a test fails if that changes.

## Account recovery

Sage sends no email — there is no SMTP anywhere in the tree, deliberately, so
that a complete install stays `docker compose up`. A forgotten password is
therefore recovered from a shell on the box rather than from the app.

```bash
# Which accounts exist on this instance
docker compose exec api sage list

# Set a new password (prompts twice, nothing is echoed)
docker compose exec -it api sage reset-password you@example.com
```

The email may be omitted when the instance has exactly one account.

**What it does.** Sets the password using better-auth's own hasher — the same
code path signup uses — and then **signs that user out of every existing
session**. Your other devices will need to log in again. That is deliberate: a
reset that left old sessions running would give false comfort if someone else
knew the old password.

**Without `-it`** (in a script, or over a pipe) there is no terminal to prompt
on, so the command generates a strong password and prints it once. Change it
after signing in.

**A password is never accepted as an argument.** There is no `--password` flag,
because it would be saved in your shell history and visible in `ps` output.

Before writing anything, the command prints the database it is about to modify.
Check it if you run more than one Sage instance on the same host.

**Do not reset passwords with SQL.** better-auth stores the credential in
`account.password` in its own scrypt format, which it is free to change. A hand
written hash that is almost right produces an account that silently cannot log
in — discovered by someone who is already locked out.

## Backup and restore

The JSON export in **Settings → Your data** is a copy of what you entered — good
for reading, for moving to another tool, and for keeping alongside your records.
**It is not a backup**: there is no import for it, and it deliberately omits
Sage's internal bookkeeping.

For disaster recovery, dump the database. It is complete by construction, and
unlike an app-level export it cannot silently drift out of date as the schema
changes.

The commands below run `${POSTGRES_USER:-sage}` / `${POSTGRES_DB:-sage}`
through the **host** shell, not the container — it never reads your `.env`, so
if you customized either value there, substitute your real values in place of
these before running them.

```bash
# Snapshot (writes to the current directory)
docker compose exec -T db pg_dump -U "${POSTGRES_USER:-sage}" -d "${POSTGRES_DB:-sage}" \
  > "sage-$(date +%F).sql"
```

Restore replaces everything in the database. Do it on a fresh volume so you are
never merging an old dump into a live schema:

```bash
# WARNING: `down -v` DELETES the current database volume. Take a dump first.
docker compose down -v
# --wait blocks until the healthcheck passes. On a fresh volume the entrypoint
# runs initdb and restarts the server, so a `psql` fired right after `up -d`
# usually hits "the database system is starting up".
docker compose up -d --wait db
docker compose exec -T db psql -U "${POSTGRES_USER:-sage}" -d "${POSTGRES_DB:-sage}" \
  < sage-2026-08-10.sql
docker compose up -d
```

Keep dumps somewhere other than the machine running Sage — a backup that dies
with the host is not one.

## Known rough edges

**A custom holding cannot be removed from the app.** You can create one and
edit it, and deleting its transactions clears the position, but there is no
delete route for the instrument itself — a custom holding with no transactions
against it stays in the instrument picker until you remove it with SQL:

```bash
docker compose exec -T db psql -U "${POSTGRES_USER:-sage}" -d "${POSTGRES_DB:-sage}" \
  -c "delete from instrument where symbol = 'YOUR-CUSTOM-SYMBOL';"
```

Its `custom_holding` settings row and any `manual_price` marks cascade from
that delete. The statement fails if the symbol still has transactions, which is
the intended guard — delete those in the app first.

## Security defaults checklist

- [x] `BETTER_AUTH_SECRET` ≥ 32 random chars — **enforced**: the API refuses to
      start under `NODE_ENV=production` (which the Compose file sets) if the
      secret is still the string from `.env.example`. Generate one with
      `openssl rand -hex 32`. Outside production the example value is accepted,
      so the dev quick start stays a single command.
- [ ] Postgres password not `sage` on any internet-facing host — see
      [the database password](#the-database-password)
- [ ] Postgres port not published to the world (Compose binds `127.0.0.1` by default)
- [ ] **On a rented server: web and API bound to a private interface before the
      first `docker compose up`**, not after. The shipped Compose publishes them
      on `0.0.0.0`, and the URL variables do not change that — see
      [On a rented server](#on-a-rented-server-the-urls-are-not-what-protects-you).
      Verify with `curl http://<public-ip>:3000` from elsewhere; it must fail.
- [ ] Firewall in front of the machine on any public host — on Hetzner, a Cloud
      Firewall rather than `ufw`, since Docker's own iptables rules bypass `ufw`
- [ ] Self-host: `ALLOW_SIGNUP=false` after first user. **Do it in the same
      sitting as the first sign-up.** Unlike Postgres, the web and API
      containers publish on `0.0.0.0`, which is what makes the LAN address
      above work from a phone — so between `docker compose up` finishing and
      this flag being set, anyone on the same network can reach the signup page
      and claim the instance. The window is usually a minute; it is not zero.
      On a public IP, "the same network" means everyone.
- [ ] HTTPS reverse proxy in front of web + API; `AUTH_BASE_URL`, `WEB_ORIGIN`
      and `NEXT_PUBLIC_SAGE_API_URL` use `https://`
- [ ] Image pinned to a version (`SAGE_VERSION`), and a database dump taken
      before each upgrade

## Market data

Sage has **no licensed market-data feed**: by default it reads prices through
an unofficial Yahoo client. Which providers it supports, what their free tiers
cover, what you see when one fails, and what that means for an instance other
people can use are all in [MARKET-DATA.md](./MARKET-DATA.md). Read it before
you rely on the numbers.

## Running a public demo

`DEMO_MODE=true` turns an instance into a public, read-only demo: one shared
account holding an invented portfolio, entered with a single button and no
password. `deploy/demo/` holds everything it needs.

**What demo mode does.** Every visitor shares one account, so the server, not
the UI, refuses anything that would change it:

- Every `POST`, `PUT`, `PATCH` and `DELETE` answers `403 demo_read_only`. The
  one exception is `POST /mcp`, the read-only agent endpoint, whose transport
  is JSON-RPC over POST.
- better-auth answers only `get-session`, `sign-out` and the demo sign-in.
  Change-password, change-email, delete-user and revoke-sessions would lock
  every other visitor out, and list-sessions would show each visitor everyone
  else's sessions. It is an allowlist, so endpoints better-auth adds later are
  refused too.
- No password exists. `POST /api/auth/demo/sign-in` issues a browser-session
  cookie for the demo account through better-auth's own session code, with no
  IP address or browser stored against it.
- The API never calls a market-data provider. It serves only what the
  nightly reset stored (`apps/api/src/demo/offline-provider.ts`): a symbol the
  demo does not hold has no data, search finds nothing, and news and analyst
  ratings are empty, with News left out of the navigation. A visitor cannot
  make the server fetch anything, which keeps the demo clear of redistributing
  provider data ([Licensing](./MARKET-DATA.md#licensing)).
- Per-client rate limits: 600 requests a minute overall, and 120 on routes
  that take any symbol (instruments, asset pages, benchmarks, news) and on
  `/mcp`. They cap the database work one client can cause. Counts live in
  memory only.
- The web app shows a banner on every page, replaces the sign-in form with an
  "Explore the demo" button, and explains a refused write as the demo being
  read-only.

The API refuses to start with `DEMO_MODE=true` and sign-up open.

**The portfolio** is built by `sage demo reset` (`apps/api/src/demo/seed.ts`):
an invented European investor who started in January 2022 with a lump sum and
has put in a fixed amount every month since, buying whichever holding was
furthest under its target. Trades are priced at each day's real close, and
dividends arrive from each holding's real payment history, so the demo is
current without anyone touching it. The command is the only thing on a demo
server that reaches a provider: it fetches price history, quotes, benchmarks
and profiles first, then deletes the demo account and builds it again in
seconds, so an outage leaves yesterday's demo standing. A systemd timer runs
it nightly.

**Setting one up** on an Ubuntu 24.04 server, with DNS for both hosts already
pointing at it:

```bash
curl -fsSLO https://raw.githubusercontent.com/bjarkeef/sage/main/deploy/demo/setup.sh
DEMO_HOST=demo.example.org DEMO_API_HOST=api.demo.example.org bash setup.sh
```

It installs Docker if it is missing, clones Sage to `/opt/sage-demo`, writes a
`.env` with fresh secrets, starts the stack behind Caddy (HTTPS from Let's
Encrypt, no access log), seeds the demo and installs the nightly timer. The web
and API ports are bound to loopback and the database has no host port at all;
only Caddy's 80 and 443 face the internet.

**On a machine that already runs other things**, the demo keeps to itself. It
runs as its own Compose project (`sage-demo`), so its containers, network and
database volume never mix with another Sage on the same machine. If a reverse
proxy already holds 80 and 443, run setup with `DEMO_PROXY=none`: Caddy stays
off, and the script prints the two local upstreams to add to that proxy. Move
them with `DEMO_WEB_PORT` / `DEMO_API_PORT` if 3000 or 3001 are taken. That
proxy must terminate HTTPS for both hosts, append the client's address to
`X-Forwarded-For`, and should not log visitors' addresses.

The demo's containers are also tighter than the stock stack's: no privilege
escalation, no Linux capabilities for the web and API processes, and limits on
memory (`DEMO_WEB_MEMORY`, `DEMO_API_MEMORY`, `DEMO_DB_MEMORY`) and process
count, so a bad night stays inside the demo. Put a firewall in
front that allows 22, 80 and 443 only — on Hetzner a Cloud Firewall, since
Docker's own iptables rules bypass `ufw`.

Two settings matter beyond the usual four URLs:

- `AUTH_COOKIE_DOMAIN` — the web host, here `demo.example.org`. The web app
  reads the session cookie on its own host, and the API at
  `api.demo.example.org` must set it there. This works for any install with the
  API on a subdomain of the web host, not just a demo.
- `TRUST_PROXY=true` — the rate limits key on the last `X-Forwarded-For`
  entry, which Caddy sets. Never set it without such a proxy in front: the
  header is otherwise whatever the client chose.

The demo's entry page carries a short privacy notice: the two session
cookies, no stored addresses or browser details, the minute-long rate-limit
memory. `DEMO_OPERATOR` (for example `"Example ApS, privacy@example.com"`) names
who runs the demo in that notice. Set it: visitors are owed the name of whoever
processes their address.

A demo has no MCP access by default. `DEMO_MCP_TOKEN=generate` at setup is
an opt-in for operators who want one: it publishes a single read-only token for
the demo account at `https://<api host>/mcp`, which reads the invented
portfolio and nothing else.

Updating the demo: run `setup.sh` again, with `SAGE_REF` set to the branch or
tag to deploy. It keeps the existing `.env` and its secrets, rebuilds, and
reseeds. After a successful build it also tidies up after itself. It removes
superseded images of the demo's own Compose project. It also trims Docker's
build cache, oldest entries first, to `DEMO_BUILD_CACHE_MAX` (default `3gb`).
That cache is shared by every build on the machine, so it is trimmed rather
than wiped: recent builds stay fast. Set `DEMO_BUILD_CACHE_MAX=off` to leave
it alone.
`.github/workflows/demo-uptime.yml` checks every two hours that it is up, still
in demo mode, and enterable, once the repository variables `DEMO_URL` and
`DEMO_API_URL` are set.

## Licence, and running Sage for other people

Sage is AGPL-3.0-only. Anyone may run, study, modify and share it. If you run
a **modified** Sage as a network service for other people, the AGPL requires
you to offer them the source of your modified version. Running it unmodified,
or for yourself, carries no such duty.

Two things stand between this repository and a Sage you host for others, and
neither is a licence question:

- **Market data.** The free sources Sage uses by default do not allow showing
  their data to other people. A shared instance needs a licensed provider
  first; see [Licensing](./MARKET-DATA.md#licensing).
- **Signup.** `ALLOW_SIGNUP=true` opens registration to anyone who can reach
  the instance. Each account only ever sees its own portfolio, but there is no
  invite flow, email verification or billing in this repository.

`GET /public-config` is how the web app learns, before anyone signs in,
whether sign-up is open, whether the instance has any accounts yet, and
whether it is a demo.

Contributions are accepted under a Contributor License Agreement; why, and what
it does and does not grant, is in [CONTRIBUTING.md](../CONTRIBUTING.md#license-and-the-cla).
