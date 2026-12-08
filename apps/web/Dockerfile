# The web image: the Next.js app as a standalone Node server.
# Published as ghcr.io/bjarkeef/sage-web (see .github/workflows/docker.yml), and
# built from source by the root docker-compose.yml.
#
# Nothing about a particular install is built in. The browser's API URL and the
# default logo.dev key are read from the environment when the server runs and
# handed to the browser as /runtime-config.js (apps/web/lib/runtime-config.ts),
# so one published image serves any address. They used to be build args, which
# meant every self-hoster had to build their own image, and a changed URL
# without a rebuild failed every request while the page itself still loaded.

# ---- base ----
FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@11.5.0 --activate
WORKDIR /app

# ---- deps ----
# From the lockfile alone, as in apps/api/Dockerfile: a hand-kept list of
# workspace package.json files is a list that goes stale.
FROM base AS deps
COPY pnpm-lock.yaml ./
RUN pnpm fetch

# ---- build ----
FROM deps AS build
COPY . .
RUN pnpm install --frozen-lockfile --offline
ENV SAGE_STANDALONE=true NEXT_TELEMETRY_DISABLED=1
RUN pnpm turbo run build --filter=@sage/web

# ---- runtime ----
FROM node:22-alpine AS runtime
RUN addgroup -S sage && adduser -S sage -G sage
WORKDIR /app

COPY --from=build /app/apps/web/.next/standalone ./
COPY --from=build /app/apps/web/.next/static apps/web/.next/static
COPY --from=build /app/apps/web/public apps/web/public

# HOSTNAME: Next's standalone server binds to $HOSTNAME, and Docker sets that
# to the container id, which resolves to one interface only.
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
USER sage
EXPOSE 3000
# /runtime-config.js, not /: the root redirects a signed-out visitor, and this
# route answers without a session or the API. 127.0.0.1 for the reason given in
# apps/api/Dockerfile.
HEALTHCHECK --interval=10s --timeout=3s --start-period=20s --retries=5 \
  CMD wget --spider -q http://127.0.0.1:3000/runtime-config.js || exit 1
CMD ["node", "apps/web/server.js"]

ARG VERSION=dev
ARG REVISION=unknown
LABEL org.opencontainers.image.title="Sage web" \
      org.opencontainers.image.description="Sage, a self-hosted dividend and portfolio tracker: web app" \
      org.opencontainers.image.source="https://github.com/bjarkeef/sage" \
      org.opencontainers.image.url="https://github.com/bjarkeef/sage" \
      org.opencontainers.image.documentation="https://github.com/bjarkeef/sage/blob/main/docs/DEPLOYMENT.md" \
      org.opencontainers.image.licenses="AGPL-3.0-only" \
      org.opencontainers.image.version="$VERSION" \
      org.opencontainers.image.revision="$REVISION"
