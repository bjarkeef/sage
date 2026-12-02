#!/usr/bin/env bash
# One-time setup of a public Sage demo on a fresh Ubuntu 24.04 server.
# See docs/DEPLOYMENT.md, "Running a public demo".
#
#   DEMO_HOST=demo.example.org DEMO_API_HOST=api.demo.example.org \
#     bash setup.sh
#
# Optional:
#   DEMO_MCP_TOKEN=generate   publish a read-only MCP token for the demo
#                             (printed at the end; it is meant to be public)
#   SAGE_REF=main             branch or tag to deploy
#
# Run as root. Safe to re-run: it keeps an existing .env and its secrets.
set -euo pipefail

: "${DEMO_HOST:?set DEMO_HOST, e.g. demo.example.org}"
: "${DEMO_API_HOST:?set DEMO_API_HOST, e.g. api.demo.example.org}"
SAGE_REF="${SAGE_REF:-main}"
DIR=/opt/sage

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

echo "==> packages"
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -y -q ca-certificates curl git openssl unattended-upgrades docker.io docker-compose-v2
systemctl enable --now docker unattended-upgrades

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

POSTGRES_USER=sage
POSTGRES_PASSWORD=$pg_password
POSTGRES_DB=sage
DATABASE_URL=postgres://sage:$pg_password@db:5432/sage
ENV
fi

compose=(docker compose -f docker-compose.yml -f deploy/demo/docker-compose.demo.yml)

echo "==> build and start"
"${compose[@]}" up -d --build --wait

echo "==> seed the demo portfolio"
"${compose[@]}" exec -T api sage demo reset

echo "==> nightly reset"
install -m 0644 deploy/demo/sage-demo-reset.service /etc/systemd/system/
install -m 0644 deploy/demo/sage-demo-reset.timer /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now sage-demo-reset.timer

echo
echo "Done. Open https://$DEMO_HOST once DNS for both hosts points here."
token="$(grep -E '^DEMO_MCP_TOKEN=' .env | cut -d= -f2-)"
if [[ -n "$token" ]]; then
  echo "Public MCP endpoint: https://$DEMO_API_HOST/mcp"
  echo "Public demo token:   $token"
fi
