#!/usr/bin/env bash
# Smoke-tests a running Sage stack: the promise the README makes to a
# self-hoster, checked from outside the containers. CI runs it against both
# the source build (self-host-smoke.yml) and the published images
# (docker.yml), so the two paths cannot drift apart unnoticed.
#
#   deploy/smoke.sh docker compose -f deploy/compose.yml
#
# Arguments are the compose command to use for `exec`. The stack must already
# be up and healthy (`up -d --wait`), with NEXT_PUBLIC_SAGE_API_URL set to
# $SMOKE_API_URL (default http://localhost:3001).
set -euo pipefail

compose=("$@")
[ ${#compose[@]} -gt 0 ] || compose=(docker compose)
api=${SMOKE_API_URL:-http://localhost:3001}
web=${SMOKE_WEB_URL:-http://localhost:3000}
email="smoke-$(date +%s)@example.com"

step() { printf '\n== %s\n' "$*"; }

step "API answers"
curl --fail --silent --show-error "$api/health"
echo
curl --fail --silent --show-error "$api/public-config"
echo

step "Web answers"
# `/` redirects a signed-out visitor to /sign-in, so follow it.
curl --fail --silent --show-error --location -o /dev/null "$web"

step "Browser gets the API URL the server runs with"
# A published image is built once and must work at any address. If this ever
# reports the build-time default instead of the configured URL, every request
# from a browser on a real install fails while the page still loads.
config=$(curl --fail --silent --show-error "$web/runtime-config.js")
echo "$config"
expected="\"apiUrl\":\"${api%/}\""
grep -qF "$expected" <<<"$config" || {
  echo "expected $expected in /runtime-config.js" >&2
  exit 1
}

step "Signup works end to end"
# Exercises what a fresh install depends on and nothing else does: migrations
# having actually run, and the auth hook seeding a portfolio.
curl --fail --silent --show-error \
  -X POST "$api/api/auth/sign-up/email" \
  -H 'Content-Type: application/json' \
  -d "{\"email\":\"$email\",\"password\":\"correct-horse-battery-staple\",\"name\":\"Smoke\"}" \
  -o /dev/null

step "Account recovery works in the shipped image"
# Guards the Dockerfile's /usr/local/bin/sage wrapper, and the one path no unit
# test can reach: a real reset against a real database, with no TTY. `-T`
# selects the branch that generates a password instead of prompting; its
# stdout is discarded so the password never reaches a CI log.
"${compose[@]}" exec -T api sage list
"${compose[@]}" exec -T api sage reset-password "$email" >/dev/null

step "Runs as an unprivileged user"
for svc in api web; do
  uid=$("${compose[@]}" exec -T "$svc" id -u)
  [ "$uid" != "0" ] || {
    echo "$svc runs as root" >&2
    exit 1
  }
  echo "$svc uid=$uid"
done

step "Stops promptly"
# Node is PID 1 in both containers. Without a SIGTERM handler `docker stop`
# waits out its timeout (10s) and then kills the process.
for svc in api web; do
  start=$(date +%s)
  "${compose[@]}" stop -t 20 "$svc" >/dev/null 2>&1
  took=$(($(date +%s) - start))
  echo "$svc stopped in ${took}s"
  [ "$took" -lt 10 ] || {
    echo "$svc ignored SIGTERM" >&2
    exit 1
  }
done

step "All checks passed"
