# syntax=docker/dockerfile:1

FROM node:26-slim AS base
RUN npm install -g pnpm@12.11.2
WORKDIR /app
ENV TURBO_TELEMETRY_DISABLED=1
ENV CI=true
ENV PNPM_HOME=/pnpm
ENV PATH="${PNPM_HOME}:${PATH}"
ENV PNPM_STORE_DIR=/pnpm/store

FROM base AS prune
COPY . .
# Prune with the turbo version the repo pins, so prune and build agree. pnx downloads it; the
# repo's dependencies are not installed yet in this stage.
RUN pnx "turbo@$(node -p 'require("./package.json").devDependencies.turbo')" prune api --docker

FROM base AS builder
ARG TURBO_TEAM
ENV TURBO_TEAM=$TURBO_TEAM
COPY --from=prune /app/out/json/ .
COPY --from=prune /app/out/full/ .
COPY --from=prune /app/out/pnpm-lock.yaml ./pnpm-lock.yaml
COPY --from=prune /app/out/pnpm-workspace.yaml ./pnpm-workspace.yaml
COPY scripts ./scripts
COPY docs ./docs
# GVS + BuildKit store mounts leave bin shims (tsc, rimraf, …) pointing at missing
# files under --ignore-scripts. Keep GVS for local Next/Turbopack; disable in images.
RUN sed -i '/^enableGlobalVirtualStore:/d' pnpm-workspace.yaml
RUN --mount=type=cache,id=bondery-pnpm-store-v4,target=/pnpm/store,sharing=locked \
    pnpm install --frozen-lockfile --ignore-scripts --no-runtime --store-dir "${PNPM_STORE_DIR}"
ENV DATABASE_URL=postgresql://postgres:password@127.0.0.1:54322/bondery
# turbo builds the API after its workspace packages and replays unchanged ones from the remote
# cache. The token is a BuildKit secret, so it never lands in an image layer.
RUN --mount=type=secret,id=turbo_token \
    export TURBO_TOKEN="$(cat /run/secrets/turbo_token 2>/dev/null || true)" && \
    pnpm exec turbo run build --filter=api
# Stage the files each runtime workspace package publishes (package.json + its `files`
# field) at the same relative paths. --filter-prod skips devDependency-only packages.
RUN pnpm -r --filter-prod "api..." exec node /app/scripts/pkg/stage-package-files.mjs /app /stage

# Production dependencies of the API and its workspace packages, installed from the
# pruned manifests only. Workspace packages stay relative symlinks into /app/packages.
FROM base AS prod-deps
COPY --from=prune /app/out/json/ .
COPY --from=prune /app/out/pnpm-lock.yaml ./pnpm-lock.yaml
COPY --from=prune /app/out/pnpm-workspace.yaml ./pnpm-workspace.yaml
RUN sed -i '/^enableGlobalVirtualStore:/d' pnpm-workspace.yaml
# --ignore-scripts keeps workspace `prepare` scripts (they need devDependencies) from
# running. `rebuild --pending` then runs the allowBuilds dependency scripts that were
# skipped, for example @prisma/engines downloading the schema engine for `migrate deploy`.
# The store lives in this stage, not in a cache mount, so pnpm hardlinks node_modules files
# to it: files with the same content share one inode, and the runner COPY keeps those links.
# A cache-mounted store is another filesystem, so pnpm would copy every file instead.
RUN pnpm install --frozen-lockfile --prod --ignore-scripts --no-runtime \
      --filter-prod "api..." --store-dir /prod-store \
  && pnpm rebuild --pending --store-dir /prod-store
COPY --from=builder /stage/ ./
WORKDIR /app/apps/api
# Resolve prisma from @bondery/db (its dependency). Workspace packages are symlinks, so
# node_modules/@bondery/* paths below resolve into /app/packages.
RUN test "$(readlink -f node_modules/@bondery/db)" = /app/packages/db \
  && test ! -e node_modules/typescript \
  && ls /app/node_modules/.pnpm/@prisma+engines@*/node_modules/@prisma/engines/schema-engine-* \
  && node -e "import('@bondery/db').then(() => console.log('@bondery/db resolvable'))" \
  && node -e "import('./dist/build-app.js').then(() => console.log('API module graph links'), (e) => { if (e.code === 'ERR_MODULE_NOT_FOUND') { console.error(e); process.exit(1); } console.log('API module graph links (evaluation stopped without runtime env: ' + e.message + ')'); })" \
  && node -e "import('@bondery/test-fixtures/fixtures').then((m) => { require('node:fs').accessSync(m.BONDERY_SAMPLE_EXPORT_ZIP); console.log('@bondery/test-fixtures ships the reviewer sample export'); })" \
  && test -f node_modules/@bondery/db/prisma.config.ts \
  && test -f node_modules/@bondery/db/prisma/migrations/migration_lock.toml \
  && test -f node_modules/@bondery/db/prisma/sql/functions.sql \
  && test -f node_modules/@bondery/schemas/locale/supported-locales.json \
  && test -f node_modules/@bondery/schemas/dist/locale/supported-locales.json \
  && test -f node_modules/@bondery/translations/manifest.json \
  && node -e "import('@bondery/translations/manifest').then(() => console.log('@bondery/translations/manifest resolvable'))" \
  && sh -c 'cd node_modules/@bondery/db && DATABASE_URL=postgresql://postgres:password@127.0.0.1:54322/bondery node -e "import { createRequire } from '\''node:module'\''; import { execFileSync } from '\''node:child_process'\''; const entry=createRequire(import.meta.url).resolve('\''prisma/build/index.js'\''); execFileSync(process.execPath, [entry, '\''version'\''], {stdio:'\''inherit'\''}); console.log('\''prisma runnable from @bondery/db'\'')"' \
  && sh -c 'cd node_modules/@bondery/db && DATABASE_URL=postgresql://postgres:password@127.0.0.1:54322/bondery node -e "import { createRequire } from '\''node:module'\''; import { execFileSync } from '\''node:child_process'\''; const entry=createRequire(import.meta.url).resolve('\''prisma/build/index.js'\''); execFileSync(process.execPath, [entry, '\''validate'\''], {stdio:'\''inherit'\''}); console.log('\''prisma validate from @bondery/db cwd'\'')"' \
  && node --check dist/cli/release-migrate.js \
  && node --check dist/cli/ensure-storage-buckets.js \
  && node --check dist/cli/ensure-redis-secrets.js \
  && node --check dist/cli/ensure-stack-secrets.js

FROM node:26-slim AS runner
WORKDIR /app

ARG BONDERY_INFRA_VERSION
ARG BONDERY_INFRA_GIT_SHA

ENV NODE_ENV=production
ENV API_HOST=0.0.0.0
ENV PORT=26631
ENV BONDERY_INFRA_VERSION=$BONDERY_INFRA_VERSION
ENV BONDERY_INFRA_GIT_SHA=$BONDERY_INFRA_GIT_SHA

RUN addgroup --system --gid 1001 nodejs \
  && adduser --system --uid 1001 --ingroup nodejs nodejs

# The whole pruned workspace: root node_modules/.pnpm virtual store, apps/api, and the
# workspace packages it links to. COPY keeps the relative symlinks.
COPY --from=prod-deps --chown=nodejs:nodejs /app ./

USER nodejs
EXPOSE 26631

# The API serves HTTPS only (docs/adr/0031-internal-api-tls.mdx), so the healthcheck speaks TLS
# and verifies the certificate against the API CA. Compose sets both paths; a standalone run must
# mount the `client` volume (the CA certificate) and set these variables. A missing CA fails the
# healthcheck loudly instead of probing plaintext or skipping verification.
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "const fs=require('node:fs');const ca=process.env.BONDERY_INFRA_INTERNAL_API_CA_FILE||'/bondery-api/client/ca.crt';if(!process.env.BONDERY_PRIVATE_API_TLS_CERT_FILE){console.error('BONDERY_PRIVATE_API_TLS_CERT_FILE and BONDERY_PRIVATE_API_TLS_KEY_FILE are required');process.exit(1)}if(!fs.existsSync(ca)){console.error('no API CA at '+ca+'; mount the api-tls-client volume or set BONDERY_INFRA_INTERNAL_API_CA_FILE');process.exit(1)}require('node:https').get({ca:fs.readFileSync(ca),host:'127.0.0.1',path:'/health/live',port:Number(process.env.API_PORT||26631)},(r)=>{r.resume();process.exit(r.statusCode===200?0:1)}).on('error',()=>process.exit(1))"

# Required env is validated at process start (assertRequiredEnvAtStartup in index.ts)
# before Fastify listens — fails with named missing vars (same list as scripts/check-env.ts).
CMD ["node", "apps/api/dist/index.js"]
