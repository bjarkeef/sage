#!/usr/bin/env bash
# One-time setup of a public Sage demo on an Ubuntu 24.04 server: a fresh
# one, or a machine that already runs other things.
# See docs/DEPLOYMENT.md, "Running a public demo".
#
#   DEMO_HOST=demo.example.org DEMO_API_HOST=api.demo.example.org \
#     bash setup.sh
#
# Optional:
#   DEMO_OPERATOR="Example ApS, privacy@example.com"
#                             who runs the demo, named in its privacy notice
#   DEMO_MCP_TOKEN=generate   publish a read-only MCP token for the demo
#                             (printed at the end; it is meant to be public)
#   SAGE_REF=main             branch or tag to deploy
#   SAGE_DIR=/opt/sage-demo   where the checkout and its .env live
#   DEMO_PROXY=caddy          caddy: run Caddy for HTTPS on 80/443 (a machine
#                             with nothing else on those ports). none: leave
#                             80/443 alone and point the proxy the machine
#                             already has at the two local ports (printed at
#                             the end)
#   DEMO_WEB_PORT=3000        local ports for that proxy; change them if
#   DEMO_API_PORT=3001        something on the machine already uses them
#   DEMO_BUILD_CACHE_MAX=3gb  after a build, trim Docker's build cache (shared
#                             by every build on the machine) to this size,
#                             oldest first; off leaves it alone
#
# Run as root. Safe to re-run: it keeps an existing .env and its secrets.
set -euo pipefail

: "${DEMO_HOST:?set DEMO_HOST, e.g. demo.example.org}"
: "${DEMO_API_HOST:?set DEMO_API_HOST, e.g. api.demo.example.org}"
SAGE_REF="${SAGE_REF:-main}"
DIR="${SAGE_DIR:-/opt/sage-demo}"
DEMO_PROXY="${DEMO_PROXY:-caddy}"
DEMO_WEB_PORT="${DEMO_WEB_PORT:-3000}"
DEMO_API_PORT="${DEMO_API_PORT:-3001}"
case "$DEMO_PROXY" in
  caddy) profiles=caddy ;;
  none) profiles= ;;
  *)
    echo "DEMO_PROXY must be caddy or none" >&2
    exit 1
    ;;
esac

if [[ $EUID -ne 0 ]]; then
  echo "run as root" >&2
  exit 1
fi

# The API sets its session cookie for the web host's domain, so the API host
# has to sit under it: demo.example.org + api.demo.example.org.
if [[ "$DEMO_API_HOST" != *".$DEMO_HOST" ]]; then
  echo "DEMO_API_HOST must be a subdomain of DEMO_HOST (e.g. api.$DEMO_HOST)" >&2
  exit 1
fi

# On a machine that already has Docker, leave its packages alone, apart from
# the two tools this script itself needs.
if docker compose version > /dev/null 2>&1; then
  echo "==> packages: Docker Compose already installed, skipping"
  missing=()
  for tool in git openssl; do
    command -v "$tool" > /dev/null || missing+=("$tool")
  done
  if ((${#missing[@]})); then
    echo "==> installing ${missing[*]}"
    DEBIAN_FRONTEND=noninteractive apt-get install -y -q "${missing[@]}"
  fi
else
  echo "==> packages"
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -q
  apt-get install -y -q ca-certificates curl git openssl unattended-upgrades docker.io docker-compose-v2
  systemctl enable --now docker unattended-upgrades
fi

echo "==> source ($SAGE_REF)"
if [[ ! -d $DIR/.git ]]; then
  git clone https://github.com/bjarkeef/sage "$DIR"
fi
git -C "$DIR" fetch --quiet origin "$SAGE_REF"
git -C "$DIR" checkout --quiet FETCH_HEAD

cd "$DIR"
if [[ ! -f .env ]]; then
  echo "==> .env (new secrets)"
  pg_password="$(openssl rand -hex 24)"
  mcp_token=""
  if [[ "${DEMO_MCP_TOKEN:-}" == "generate" ]]; then
    mcp_token="sage_pat_$(openssl rand -hex 24)"
  elif [[ -n "${DEMO_MCP_TOKEN:-}" ]]; then
    mcp_token="$DEMO_MCP_TOKEN"
  fi
  umask 077
  cat > .env <<ENV
# Written by deploy/demo/setup.sh. Holds secrets: never commit or share.
DEMO_HOST=$DEMO_HOST
DEMO_API_HOST=$DEMO_API_HOST
COMPOSE_PROFILES=$profiles
DEMO_WEB_PORT=$DEMO_WEB_PORT
DEMO_API_PORT=$DEMO_API_PORT

BETTER_AUTH_SECRET=$(openssl rand -hex 32)
AUTH_BASE_URL=https://$DEMO_API_HOST
WEB_ORIGIN=https://$DEMO_HOST
NEXT_PUBLIC_SAGE_API_URL=https://$DEMO_API_HOST
SAGE_API_URL=http://api:3001
AUTH_COOKIE_DOMAIN=$DEMO_HOST

ALLOW_SIGNUP=false
DEMO_MODE=true
TRUST_PROXY=true
DEMO_MCP_TOKEN=$mcp_token
DEMO_OPERATOR="${DEMO_OPERATOR:-}"

POSTGRES_USER=sage
POSTGRES_PASSWORD=$pg_password
POSTGRES_DB=sage
DATABASE_URL=postgres://sage:$pg_password@db:5432/sage
ENV
fi

compose=(docker compose -f docker-compose.yml -f deploy/demo/docker-compose.demo.yml)

echo "==> build and start"
"${compose[@]}" up -d --build --wait

# Compose only recreates a container whose own config changed, and Caddy's
# Caddyfile is a bind-mounted file: a checkout replaces it with a new file,
# so a running Caddy would keep serving the old one. Recreate it on every
# run, which costs a second and picks up any Caddyfile change.
if grep -qE '^COMPOSE_PROFILES=.*caddy' .env; then
  echo "==> reload Caddy"
  "${compose[@]}" up -d --no-deps --force-recreate --wait caddy
fi

# Each re-run rebuilds the images, and Docker keeps what the last build left
# behind: on a 2 vCPU box with a small disk, three redeploys in a day took it
# from 49% to 62%. Only after the build above succeeded, so a failed deploy
# keeps everything it might need to be retried or rolled back.
echo "==> tidy Docker"
project="$("${compose[@]}" config 2> /dev/null | sed -n 's/^name: //p;T;q' || true)"
# Superseded images of this stack only: the label is how Compose marks the
# images it built, so nothing another project built is touched.
if [[ -n "$project" ]]; then
  docker image prune -f --filter "label=com.docker.compose.project=$project" > /dev/null
fi
# Build cache has no owner: Docker keeps one cache for every build on the
# machine. So it is trimmed, never wiped: the oldest entries go until it fits
# DEMO_BUILD_CACHE_MAX, which leaves this stack's latest build (the next
# redeploy's head start) and anything recent another project built. It only
# ever removes cache, which a build recreates; never an image, container or
# volume. DEMO_BUILD_CACHE_MAX=off leaves the cache alone.
cache_max="${DEMO_BUILD_CACHE_MAX:-3gb}"
if [[ "$cache_max" != "off" ]]; then
  if docker builder prune --help 2> /dev/null | grep -q -- '--max-used-space'; then
    docker builder prune -f --max-used-space "$cache_max" > /dev/null
  else
    docker builder prune -f --keep-storage "$cache_max" > /dev/null
  fi
fi
docker system df

echo "==> seed the demo portfolio"
"${compose[@]}" exec -T api sage demo reset

echo "==> nightly reset"
sed "s|^WorkingDirectory=.*|WorkingDirectory=$DIR|" deploy/demo/sage-demo-reset.service \
  > /etc/systemd/system/sage-demo-reset.service
chmod 0644 /etc/systemd/system/sage-demo-reset.service
install -m 0644 deploy/demo/sage-demo-reset.timer /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now sage-demo-reset.timer

echo
if [[ -z "$profiles" ]]; then
  web_port="$(grep -E '^DEMO_WEB_PORT=' .env | cut -d= -f2-)"
  api_port="$(grep -E '^DEMO_API_PORT=' .env | cut -d= -f2-)"
  echo "Point your existing reverse proxy at the demo, with HTTPS on both hosts:"
  echo "  https://$DEMO_HOST     -> http://127.0.0.1:${web_port:-3000}"
  echo "  https://$DEMO_API_HOST -> http://127.0.0.1:${api_port:-3001}"
  echo "It must append the client's address to X-Forwarded-For (the rate limit"
  echo "keys on the last entry), and should not log visitors' addresses."
fi
echo "Done. Open https://$DEMO_HOST once DNS for both hosts points here."
token="$(grep -E '^DEMO_MCP_TOKEN=' .env | cut -d= -f2-)"
if [[ -n "$token" ]]; then
  echo "Public MCP endpoint: https://$DEMO_API_HOST/mcp"
  echo "Public demo token:   $token"
fi
