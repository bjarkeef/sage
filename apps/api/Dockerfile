# The API image: the Hono server, its migrations, and the `sage` operator CLI.
# Published as ghcr.io/bjarkeef/sage-api (see .github/workflows/docker.yml), and
# built from source by the root docker-compose.yml. Migrations run on start.

# ---- base ----
FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@11.5.0 --activate
WORKDIR /app

# ---- deps ----
# `pnpm fetch` populates the store from the lockfile ALONE. The previous version
# enumerated every workspace package.json by hand, which silently went stale —
# packages/providers/ecb was missing for weeks. This layer cannot miss a package,
# and still only re-runs when the lockfile changes.
FROM base AS deps
COPY pnpm-lock.yaml ./
RUN pnpm fetch

# ---- build ----
FROM deps AS build
COPY . .
RUN pnpm install --frozen-lockfile --offline
RUN pnpm turbo run build --filter=@sage/api
# Production dependencies of the API alone. The runtime used to copy the
# workspace's root node_modules, which is every package's dev tooling too —
# Next, its SWC binaries, turbo, TypeScript: 860 MB to run a bundle that needs
# a dozen packages. `deploy` resolves the API's own dependency tree from the
# same lockfile, offline, into a self-contained directory. `--legacy` because
# the workspace does not inject workspace packages, which pnpm 10+ otherwise
# requires; the @sage/* sources are inlined by the bundler anyway.
RUN pnpm deploy --legacy --filter=@sage/api --prod --offline /out \
  && rm -rf /out/src /out/scripts

# ---- runtime ----
# The build emits a single bundled dist/index.js with our own source and the
# workspace packages inlined, so the image needs neither packages/ nor the
# workspace wiring — only the npm dependencies left external by the bundler.
FROM node:22-alpine AS runtime
# Node runs as PID 1 with no init in front of it; the server handles SIGTERM
# itself (src/index.ts), which is what lets `docker stop` return promptly.
RUN addgroup -S sage && adduser -S sage -G sage
WORKDIR /app

COPY --from=build /out/node_modules apps/api/node_modules
COPY --from=build /out/package.json apps/api/package.json
COPY --from=build /app/apps/api/dist apps/api/dist

# `sage` on PATH, so recovery is one readable command:
#   docker compose exec -it api sage reset-password
# A package.json "bin" entry would look right and not work — this stage copies
# dist and node_modules directly with no install step, so nothing would link it.
# Must run before USER sage: /usr/local/bin is not writable by that user.
RUN printf '#!/bin/sh\nexec node /app/apps/api/dist/cli.js "$@"\n' > /usr/local/bin/sage \
  && chmod +x /usr/local/bin/sage

ENV NODE_ENV=production PORT=3001
USER sage
EXPOSE 3001
# 127.0.0.1, not localhost: busybox wget resolves localhost to [::1] first,
# and the server binds 0.0.0.0, which is IPv4 only. Without a database the
# endpoint answers 503, which is what a healthcheck should call unhealthy.
HEALTHCHECK --interval=10s --timeout=3s --start-period=30s --retries=5 \
  CMD wget --spider -q http://127.0.0.1:3001/health || exit 1
CMD ["node", "apps/api/dist/index.js"]

# Last, so a change of version or commit does not invalidate any layer above.
# `io.modelcontextprotocol.server.name` is how the MCP Registry verifies that
# this image belongs to the server.json entry naming it.
ARG VERSION=dev
ARG REVISION=unknown
LABEL org.opencontainers.image.title="Sage API" \
      org.opencontainers.image.description="Sage, a self-hosted dividend and portfolio tracker: API, migrations and read-only MCP endpoint" \
      org.opencontainers.image.source="https://github.com/bjarkeef/sage" \
      org.opencontainers.image.url="https://github.com/bjarkeef/sage" \
      org.opencontainers.image.documentation="https://github.com/bjarkeef/sage/blob/main/docs/DEPLOYMENT.md" \
      org.opencontainers.image.licenses="AGPL-3.0-only" \
      org.opencontainers.image.version="$VERSION" \
      org.opencontainers.image.revision="$REVISION" \
      io.modelcontextprotocol.server.name="io.github.bjarkeef/sage"
