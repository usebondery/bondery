# GitHub Actions layout

GitHub requires workflow files to live directly in `.github/workflows/` (no subfolders). This repo uses a **logical tree** mapped to filenames and shared building blocks.

## Logical structure

```text
verify.yml                 PR checks only (contract + path-filtered website-build)
bridge-build.yml           PR path filter: unsigned macOS universal + Windows NSIS artifacts. v1 has no updater and no signing keys.

stage/
  images.yml               -> stage-images.yml    main -> :sha; on RC cuts: whole-release smoke, then :X.Y.Z-rc.N + :beta + Dokploy beta

deploy/
  website.yml              -> deploy-website.yml  release -> promote :sha or build -> :production

release/
  bondery.yml              -> release.yml           vX.Y.Z unified production (skips -rc): stage images -> ONE smoke -> gate -> :production -> pin + deploy
  rc.yml                   -> rc-release.yml        vX.Y.Z-rc.N prerelease + staging zip; no CWS
  mcp-registry.yml         -> publish-mcp-registry.yml  workflow_dispatch or vX.Y.Z (skips -rc)
  claude-plugin.yml        -> publish-claude-plugin.yml  vX.Y.Z fast-forwards `claude-plugin` when the plugin folder changed

smoke/
  bondery-stack.yml        -> smoke-bondery-stack.yml  manual workflow_dispatch drill

shared/
  prepare-dockerignore/    -> .github/actions/shared/prepare-dockerignore/
  ghcr-login/              -> .github/actions/shared/ghcr-login/
  ghcr-login-infisical/    -> .github/actions/shared/ghcr-login-infisical/
  infisical-fetch-secrets/   -> .github/actions/shared/infisical-fetch-secrets/
  infisical-staging-secrets/ -> .github/actions/shared/infisical-staging-secrets/
  infisical-production-secrets/ -> .github/actions/shared/infisical-production-secrets/
  derive-public-urls/        -> .github/actions/shared/derive-public-urls/
  dokploy-save-compose-env/  -> .github/actions/shared/dokploy-save-compose-env/
  turbo-remote-cache/      -> .github/actions/shared/turbo-remote-cache/
  website-prune-build/     -> .github/actions/shared/website-prune-build/
  dokploy-deploy-webhook/  -> .github/actions/shared/dokploy-deploy-webhook/
  docker-build-push.yml    -> shared-docker-build-push.yml
  promote-image-tag.yml    -> shared-promote-image-tag.yml
  release-validate.yml     -> shared-release-validate.yml
  release-container.yml    -> shared-release-container.yml
  release-extension.yml    -> shared-release-extension.yml
  release-openai-plugin.yml -> shared-release-openai-plugin.yml  build + verify the OpenAI plugin ZIP; attach it to the release when `publish` is true
  smoke-bondery.yml        -> shared-smoke-bondery.yml  whole release (api + webapp) behind a real Traefik
  promote-production.yml   -> shared-promote-production.yml
```

## Naming rules

| Prefix             | Meaning                                                           | Trigger                                                                                                       |
| ------------------ | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `verify`           | Quality gates                                                     | **PR only** (`website-build` path-filtered; `contract` always runs). Uses `concurrency` to cancel stale runs. |
| `stage-images`     | Integration images on main                                        | Push to `main` (path-filtered matrix: api, webapp, website)                                                   |
| `deploy-*`         | Production CD (floating channel)                                  | Push to `release` (path-filtered); website promotes `:sha` when staged on main                                |
| `release-*`        | Versioned production releases                                     | Git tag `vX.Y.Z` (skips `-rc.`)                                                                               |
| `rc-release`       | Named RC / beta                                                   | Git tag `vX.Y.Z-rc.N`                                                                                         |
| `shared-*`         | Reusable workflows (not triggered directly)                       | `workflow_call` only                                                                                          |
| `sync-dokploy-env` | Infisical → Dokploy ops env sync                                  | `workflow_dispatch` (OIDC only; no GitHub secrets)                                                            |
| `codeql`           | Weekly CodeQL scan → code scanning alerts                         | `schedule` (Mon 04:41 UTC) + `workflow_dispatch`; no PR gate (Semgrep owns that)                              |
| `semgrep`          | PR gate (new findings fail) + weekly SARIF scan                   | `pull_request` (parallel with `verify`) + `schedule` (Wed 04:53 UTC) + `workflow_dispatch`                    |
| `trivy`            | Weekly fs scan (deps, Dockerfile, secrets) → code scanning alerts | `schedule` (Tue 04:47 UTC) + `workflow_dispatch`; built-image scan is a follow-up                             |

Display names use ASCII hyphens (for example `Stage - Webapp`) because GitHub rejects some workflow expressions when combined with certain name encodings, and because reusable-workflow `with:` blocks cannot use the `env` context.

**Branch protection:** `.github/rulesets/protect-main.json` sets `strict_required_status_checks_policy: true` so PRs must be up to date with `main` before merge. Apply with `pnpm run github:rulesets -- main`.

**Node on runners:** Host jobs pin Node 26 via `devEngines.runtime` in root `package.json` (`pnpm/setup@v1` reads it and installs the runtime). Production Docker images use `node:26-slim` with `pnpm install --no-runtime` (Node is already in the image). Host CI uses the shared `setup-pnpm` composite (`pnpm/setup` + `pnpm ci`); pnpm version comes from `packageManager` (`pnpm@12.11.2`). Docker builder stages install pnpm globally (`npm install -g pnpm@12.11.2`) — Node 25+ does not ship corepack.

**Dokploy webhooks** (Infisical **production** via OIDC):

| Infisical key                                         | Workflow                                     | Dokploy app                      |
| ----------------------------------------------------- | -------------------------------------------- | -------------------------------- |
| `BONDERY_OPS_DOKPLOY_WEBSITE_DEPLOY_WEBHOOK`          | `deploy-website.yml` (after smoke)           | `deploy/ops` marketing website   |
| `BONDERY_OPS_DOKPLOY_SERVICES_DEPLOY_WEBHOOK`         | `release.yml`                                | `deploy/bondery` product stack   |
| `BONDERY_OPS_DOKPLOY_STAGING_SERVICES_DEPLOY_WEBHOOK` | `stage-images.yml` (named RC cuts on `main`) | `bondery-beta` product stack     |
| `BONDERY_OPS_DOKPLOY_STAGING_WEBSITE_DEPLOY_WEBHOOK`  | `stage-images.yml` (named RC cuts on `main`) | `bondery-beta` marketing website |

Workflows fetch production secrets with `infisical-production-secrets`. Empty webhook skips redeploy (manual Dokploy).

**Extension release** (`shared-release-extension.yml`): `flavor: production` (CWS; omit `manifest.key`) or `flavor: staging` (GitHub RC zip; include key). Production Infisical vs staging Infisical accordingly. **Still on GitHub secrets:** `PRIVATE_CHROME_*` signing keys (CWS CRX only). **GHCR:** `BONDERY_OPS_GHCR_WRITE_TOKEN` from Infisical production (`ghcr-login-infisical`).

**Turbo remote cache** (Vercel Remote Cache): `BONDERY_OPS_TURBO_TOKEN` and `BONDERY_OPS_TURBO_TEAM` live in Infisical **production**, folder `/turbo-remote-cache`. The `turbo-remote-cache` action fetches only that folder via OIDC and exports `TURBO_TOKEN` and `TURBO_TEAM`, so every job that uses it needs `id-token: write`. A job without an OIDC token (a pull request from a fork) or without the keys runs turbo without the remote cache and shows a warning; it does not fail.

| Where                                                                                   | Mechanism                                                                                                                                           |
| --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `verify` `openapi`, `schema-contracts`, `types`, `api-tests`                            | `turbo-remote-cache` action, then `turbo run build --filter=api^...`                                                                                |
| `bridge-build`                                                                          | `turbo-remote-cache` action, then `turbo run build --filter=@bondery/bridge^...`                                                                    |
| `release` (Dokploy pin), `sync-dokploy-env`                                             | `turbo-remote-cache` action, then `turbo run build --filter=@bondery/helpers`                                                                       |
| `shared-release-extension`                                                              | `turbo-remote-cache` action, then `turbo build --filter=chrome-extension...`                                                                        |
| Docker builds (api, webapp, website): `shared-docker-build-push`, `docker-verify-build` | `turbo-remote-cache` action, then `TURBO_TEAM` build-arg and `turbo_token` BuildKit secret; each Dockerfile mounts the secret only on `turbo build` |

Build workspace packages with `turbo run build`, not `pnpm -r run build` or `pnpm --filter … run build`: only turbo reads the remote cache, and only turbo builds a package's dependencies first. Every `turbo prune` reads the turbo version from the root `package.json` (exact pin), so prune and build use the same turbo.

**Verify path filters:** `website-build` runs when marketing-site paths change. `contract` always runs. API HTTP integration (`test:api`) is not in CI; run manually when changing routes if needed. Auth integration (`pnpm --filter api run test:auth`) is local-only until the suite is repaired.

Docker builds also use GHA layer cache (`cache-from: type=gha`). Builder stages copy pruned manifests and sources, then run a single `pnpm install --no-runtime` with a BuildKit cache mount for the pnpm store (`id=bondery-pnpm-store-v4`). The lockfile does not record `devEngines.runtime` (`runtime: false`); a second frozen install against a turbo-prune lockfile otherwise fails with `missing snapshot for node@runtime`. **Next.js images (webapp, website)** use `output: 'standalone'` and copy only `.next/standalone` into the runner (plus `public` / `.next/static` into that tree). Production builds use Turbopack (Next 16.4+) with `turbopack.root` at the monorepo root and `experimental.turbopackAdditionalRoots` for the pnpm global virtual store (`PNPM_STORE_DIR` in Docker). **API** copies the `turbo prune` tree: a `prod-deps` stage installs production dependencies only, `scripts/pkg/stage-package-files.mjs` stages each runtime workspace package's `package.json` and `files`, and the runner copies that workspace with its relative symlinks (no `pnpm deploy`, so pnpm does not need injected workspace packages). `--no-runtime` skips downloading Node (already in the image); `pnpm fetch` is not used because it cannot skip runtime packages. Requires BuildKit (enabled by default in Docker 23+ and GitHub Actions `docker/build-push-action`).

## Docker channels

| Channel          | Git trigger                                        | Docker tags                                                                                                                               |
| ---------------- | -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Everyday `main`  | push `main` (not an RC cut)                        | `:sha-<short>` only                                                                                                                       |
| Named RC cut     | push `main` when package.json becomes `X.Y.Z-rc.N` | `:sha-<short>`; then, only after the whole-release smoke passed: `:X.Y.Z-rc.N`, `:beta`                                                   |
| RC tag           | `vX.Y.Z-rc.N` (`rc-release.yml`)                   | Verify `:sha-<short>` = `:X.Y.Z-rc.N` = `:beta` (no retag)                                                                                |
| Production tag   | `vX.Y.Z` (`release.yml`; skips `-rc.`)             | Promote last `:X.Y.Z-rc.N` → `:X.Y.Z`; `:production` + `:latest` for BOTH components only after ONE smoke of the whole release + CWS gate |
| Deploy (website) | push to `release`                                  | Promote `:sha-<short>` → `:production` + `:latest` when image exists on main; else build                                                  |

`:sha-<short>` is the **immutable artifact** built on `main`. Named RC cuts also tag `:X.Y.Z-rc.N` and `:beta` (same digest), but only after `stage-images.yml` smoked the whole release on the `:sha-<short>` images (`smoke_rc`). `:beta` is a floating pointer updated **only on named RC cuts that passed that smoke**, not every merge and not on the RC git tag. Push the `vX.Y.Z-rc.N` git tag after `stage-images.yml` is green: `rc-release.yml` verifies the three tags share one digest. `vX.Y.Z` promotes that named RC digest; drop-rc is changelog / `package.json` / CWS. `:latest` is an alias of `:production` — pin CalVer (`BONDERY_INFRA_VERSION=X.Y.Z`), never `:latest`. Health `version` follows runtime `BONDERY_INFRA_VERSION` when it is production CalVer — never the word `beta`.

Release workflows support `retry-promote` dispatch on `release.yml` with default `source: rc` (last named RC; missing RC fails). Use `source: tag-sha` to promote the tag commit `:sha-*`, or `force_rebuild: true` to rebuild from source.

### Release is one unit

`release.yml` never smokes, promotes, or deploys one component alone:

1. `release_api` and `release_webapp` (`shared-release-container.yml`) only make the image available at `X.Y.Z`.
2. `smoke_release` (`shared-smoke-bondery.yml`) runs `deploy/bondery/scripts/smoke-release.mjs --tag X.Y.Z`: api and webapp up together, behind a real Traefik (the version Dokploy runs) on a root-owned folder, with requests for the api and storage domains sent through it.
3. `extension_production_gate` (environment `production-containers`) waits for you when the release includes the extension.
4. `promote_production_api` and `promote_production_webapp` move `:production` and `:latest`. Neither runs unless `smoke_release` passed.
5. `deploy_production` runs only when every component is promoted. A component counts as absent only when `detect_changes` says it is unchanged (a `retry-promote` of one component). It pins `BONDERY_INFRA_VERSION=X.Y.Z` on the Dokploy production Compose app through the Dokploy API (`deploy/scripts/pin-dokploy-version.mjs`), then calls the deploy webhook. The deploy never follows the floating `:production` tag.
6. `github_release_finalize` publishes the GitHub release only when all of the above succeeded.

`shared-release-validate.yml` also fails a release whose `MIN_EXTENSION_VERSION` is above the newest published GitHub release (`scripts/check/check-min-extension-version.mjs`).

Compose names the production version by default (`sync-version` stamps `${BONDERY_INFRA_VERSION:-X.Y.Z}`), so the compose file of `vX.Y.Z` runs `X.Y.Z`. Self-hosters set **`BONDERY_INFRA_VERSION=X.Y.Z`** to override it — both api and webapp images. RC is not a self-host channel.

## Local Docker builds

BuildKit is required for pnpm store cache mounts (`DOCKER_BUILDKIT=1` on older Docker).

```bash
cp .dockerignore.api .dockerignore    # or .dockerignore.webapp / .dockerignore.website
DOCKER_BUILDKIT=1 docker build -f apps/api/Dockerfile .
# website:
DOCKER_BUILDKIT=1 docker build -f apps/website/Dockerfile .
```

If you change lockfile layout or pnpm major version, bump the BuildKit cache id in Dockerfiles (`bondery-pnpm-store-v4`) to avoid stale store entries.

## Release smoke and Infisical

**Infisical environment slugs** (`bondery-secrets`, EU): `development` (local `pnpm run env:pull`), `staging` (release smoke SMTP), `production` (Dokploy sync, extension publish, Dokploy CD webhooks). Slugs match the Infisical display names.

**Production Infisical keys for CI** (in addition to runtime/Dokploy sync keys):

| Key                                                                    | CI use                                                                         |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `BONDERY_OPS_DOKPLOY_SERVICES_DEPLOY_WEBHOOK`                          | Product stack redeploy after unified release                                   |
| `BONDERY_OPS_DOKPLOY_WEBSITE_DEPLOY_WEBHOOK`                           | Marketing website redeploy (`deploy-website.yml`)                              |
| `BONDERY_INFRA_CHROME_EXTENSION_ID`, `BONDERY_OPS_CHROME_PUBLISHER_ID` | Chrome Web Store API                                                           |
| `BONDERY_OPS_GHCR_WRITE_TOKEN`                                         | GHCR login (docker build, promote, smoke pull)                                 |
| `BONDERY_OPS_MCP_REGISTRY_PRIVATE_KEY`                                 | Ed25519 seed (hex) for `mcp-publisher login http` (`publish-mcp-registry.yml`) |
| `BONDERY_INFRA_WEBAPP_DOMAIN`, `BONDERY_INFRA_API_DOMAIN`              | Derive extension build URLs                                                    |
| `BONDERY_PUBLIC_OAUTH_CLIENT_ID`                                       | Extension PKCE OAuth client id (must not equal the webapp BFF client)          |

**MCP Registry** (`publish-mcp-registry.yml`): publishes root `server.json` as `com.usebondery/mcp` (`https://api.usebondery.com/mcp`). Auth is HTTP (`mcp-publisher login http --domain usebondery.com`). `GET https://usebondery.com/.well-known/mcp-registry-auth` must already return **200** `text/plain` with no redirect (marketing website on `release`; the registry client does not follow redirects). Publish uses Infisical **production** `BONDERY_OPS_MCP_REGISTRY_PRIVATE_KEY` (never GitHub secrets, never Dokploy). Development and staging have distinct seeds under the same name; they are not used to publish. First publish: merge → website CD → curl 200 on the proof URL → Infisical OIDC allows this workflow → `workflow_dispatch`. Later production tags `vX.Y.Z` republish (RC tags are skipped).

**Claude plugin** (`publish-claude-plugin.yml`): the Claude directory follows one git ref, `claude-plugin`. A new tag does not move a ref the directory already tracks, so the workflow fast-forwards that branch to the `vX.Y.Z` commit when the folder changed. Production tags `vX.Y.Z` may move `claude-plugin`; RC tags never do. `workflow_dispatch` takes a `vX.Y.Z` tag and checks out that tag. The run needs `contents: write` and nothing else: no Infisical, no registry key. It fails when `llm-plugins/claude/.claude-plugin/plugin.json` still carries an RC string, and it treats a version-only bump as a green skip so no review opens. The plugin folder is content, not a pnpm workspace package. `verify.yml` runs `pnpm run check:llm-plugins` on every pull request. Portal Submit and Publish stay human steps.

**Claude plugin manifest.** The source of truth is `llm-plugins/src/plugin.config.json`. The config has no version. `node scripts/pkg/build-llm-plugins.mjs` writes `llm-plugins/claude` and `llm-plugins/openai`. `pnpm run sync-version` runs that builder in write mode. The builder stamps the root `package.json` version on both manifests. OpenAI has no git ref. Its ZIP is the artifact: see the OpenAI plugin ZIP paragraph.

**OpenAI plugin ZIP** (`shared-release-openai-plugin.yml`): builds the OpenAI plugin ZIP from the tag, verifies it, and keeps it as an Actions artifact. With `publish: true` it also attaches `bondery-openai-plugin-X.Y.Z.zip` to the GitHub release of that tag. A human downloads the ZIP and submits it in the OpenAI portal. No API takes a submission, and Portal Submit and Publish stay human. The ZIP is never committed. The workflow takes `workflow_call` and `workflow_dispatch` with the inputs `tag` and `publish`. It uses no secret and no Infisical. Only the `publish` job has `contents: write`.

| Caller                                  | Job                     | `publish` | Result                                                                                                                                                                                                                                    |
| --------------------------------------- | ----------------------- | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `release.yml` (tag `vX.Y.Z`, push only) | `release_openai_plugin` | `true`    | Attaches the ZIP to the draft release. Needs `validate` and `github_release_init`. Not in `needs` of `deploy_production`, `promote_production_*`, or `github_release_finalize`, so a ZIP failure never marks a good release "do not pin". |
| `rc-release.yml` (tag `vX.Y.Z-rc.N`)    | `release_openai_plugin` | `false`   | Rehearsal of the production path. Artifact only, never a release asset, so an RC manifest cannot be submitted by mistake. Not in `needs` of `github_release_finalize`.                                                                    |

The job runs `check:llm-plugins`, then `build-llm-plugins.mjs --zip --release-notes`, then `check-openai-zip.mjs`. It compares `llm-plugins/openai` with the previous production tag through `scripts/release/plugin-diff.mjs` and writes the result to the job summary. That comparison is with the previous release, not with the last portal submission. `publish-claude-plugin.yml` uses the same script for the Claude folder.

The Claude manifest sets `icon`, `documentationUrl`, `supportUrl`, `privacyPolicyUrl`, and `termsOfServiceUrl`. `apps/website/scripts/generate-icons.ts` writes `llm-plugins/src/assets/icon.png` on website `prebuild` and `predev`. The builder copies that file into both packages. These fields are absent: `dependencies`, `defaultEnabled`, `metadata`, `userConfig`, and every component key. `skills/` and `.mcp.json` use their default paths. `pnpm run check:llm-plugins` checks that a listing field points inside the bundle or uses `https://`.

**Ops checklist (Infisical UI — before relying on Infisical-only CI):**

1. Populate production keys above.
2. Machine identity `f8b9e69d-bc32-4066-ad99-8ad6ecff2d21` — **read** on **production** and **staging**.
3. OIDC subjects cover: `release.yml`, `rc-release.yml`, `shared-release-extension.yml`, `deploy-website.yml`, `publish-mcp-registry.yml`, smoke workflows, `sync-dokploy-env.yml`.
4. Audience: `https://github.com/usebondery`.
5. Production folder `/turbo-remote-cache` holds `BONDERY_OPS_TURBO_TOKEN` and `BONDERY_OPS_TURBO_TEAM`.
6. GitHub retains only Chrome signing (`PRIVATE_CHROME_*`) secrets.

Release smoke (`shared-smoke-bondery.yml`, `smoke-bondery-stack.yml`) boots the API with `NODE_ENV=production`, which **live-verifies SMTP** at startup. Fake `smtp.example.com` placeholders from `deploy/bondery/.env.example` fail that check.

Before `smoke-release.mjs`, workflows run `./.github/actions/shared/infisical-staging-secrets`, which uses [Infisical/secrets-action](https://github.com/Infisical/secrets-action) with **OIDC** to fetch the **staging** environment from project `bondery-secrets` (EU: `https://eu.infisical.com`). The smoke script overlays these five keys into `.env.smoke`:

- `BONDERY_PRIVATE_EMAIL_ADDRESS`
- `BONDERY_PRIVATE_EMAIL_HOST`
- `BONDERY_PRIVATE_EMAIL_PASS`
- `BONDERY_PRIVATE_EMAIL_PORT`
- `BONDERY_PRIVATE_EMAIL_USER`

**Ops checklist (Infisical UI):**

1. Machine identity `f8b9e69d-bc32-4066-ad99-8ad6ecff2d21` uses **OIDC** (not Universal Auth).
2. Bound subject includes this repo's release/smoke workflows (e.g. `repo:usebondery/bondery:ref:refs/heads/release` or workflow-scoped subjects).
3. Audience: `https://github.com/usebondery`.
4. Identity has **read** on the **staging** environment.

Jobs need `permissions.id-token: write`. No GitHub secrets are required for Infisical OIDC.

**Local smoke with real SMTP:**

```bash
infisical run --projectId=7395aabc-4cab-4cfe-aef2-a66899da5430 --env=staging --domain=https://eu.infisical.com -- \
  node deploy/bondery/scripts/smoke-release.mjs --tag 1.8.0
```

Use `defaultEnvironment: development` in `.infisical.json` for `pnpm env:pull`; release smoke uses **`staging`**; Dokploy ops sync uses **`production`**.

## Dokploy env sync (`sync-dokploy-env.yml`)

Manual workflow: upload manifest `dokploySync` keys to a Dokploy compose app via OIDC (no GitHub secrets).

| Input        | Role                                                                                                                                                                                                                         |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `deployment` | `production` — Infisical production only. `beta` — staging app secrets + production ops keys (website and services).                                                                                                         |
| `target`     | `website` (`deploy/ops`), `services` (`deploy/bondery`), or `plausible` (`deploy/plausible`). With `deployment=beta`, `website` maps to `website-beta` and `services` maps to `services-beta`. Plausible is production-only. |
| `dry_run`    | Log env names to runner console instead of uploading to Dokploy API.                                                                                                                                                         |
| `redeploy`   | POST Dokploy deploy webhook after save (`refs/heads/release` for production stacks; `refs/heads/main` for beta website and product stacks).                                                                                  |

**Infisical fetch by deployment:**

| `deployment` | App secrets source                                      | Ops keys (`BONDERY_OPS_DOKPLOY_*`) |
| ------------ | ------------------------------------------------------- | ---------------------------------- |
| `production` | production                                              | production                         |
| `beta`       | staging (after production fetch + ops snapshot restore) | production                         |

Dokploy connection creds and compose ids live in Infisical **production** — including `BONDERY_OPS_DOKPLOY_STAGING_SERVICES_*` and `BONDERY_OPS_DOKPLOY_STAGING_WEBSITE_*` for the beta stacks.

| Infisical key (production)                                | Role                                                                                                                                                 |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `BONDERY_OPS_DOKPLOY_HOST`, `BONDERY_OPS_DOKPLOY_API_KEY` | Dokploy API (required for all targets)                                                                                                               |
| `BONDERY_OPS_DOKPLOY_OPS_COMPOSE_ID`                      | Website stack compose id                                                                                                                             |
| `BONDERY_OPS_DOKPLOY_WEBSITE_DEPLOY_WEBHOOK`              | Optional redeploy for **website** when `redeploy: true`                                                                                              |
| `BONDERY_OPS_DOKPLOY_SERVICES_COMPOSE_ID`                 | Product stack compose id (`deploy/bondery`)                                                                                                          |
| `BONDERY_OPS_DOKPLOY_SERVICES_DEPLOY_WEBHOOK`             | Optional redeploy for **services** when `redeploy: true`                                                                                             |
| `BONDERY_OPS_DOKPLOY_PLAUSIBLE_COMPOSE_ID`                | Plausible stack compose id                                                                                                                           |
| `BONDERY_OPS_DOKPLOY_PLAUSIBLE_DEPLOY_WEBHOOK`            | Optional redeploy for **plausible** when `redeploy: true`                                                                                            |
| `BONDERY_OPS_DOKPLOY_STAGING_SERVICES_COMPOSE_ID`         | Beta product stack compose id (`bondery-beta`)                                                                                                       |
| `BONDERY_OPS_DOKPLOY_STAGING_SERVICES_DEPLOY_WEBHOOK`     | Optional redeploy for **beta** (`deployment=beta`, `redeploy=true`) or when `stage-images` fires; payload `refs/heads/main`                          |
| `BONDERY_OPS_DOKPLOY_STAGING_WEBSITE_COMPOSE_ID`          | Beta marketing website compose id                                                                                                                    |
| `BONDERY_OPS_DOKPLOY_STAGING_WEBSITE_DEPLOY_WEBHOOK`      | Optional redeploy for **beta website** (`deployment=beta` `target=website`, `redeploy=true`) or when `stage-images` fires; payload `refs/heads/main` |

**Uploaded keys by target:**

| Target          | Keys                                                                                                                                                                                                                                                                                                                                                                                 |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `website`       | `BONDERY_INFRA_WEBAPP_DOMAIN`, `BONDERY_INFRA_WEBSITE_DOMAIN`, `BONDERY_INFRA_PLAUSIBLE_DOMAIN`, plus `BONDERY_INFRA_TRAEFIK_PREFIX` and `BONDERY_INFRA_WEBSITE_IMAGE_TAG` when set                                                                                                                                                                                                  |
| `website-beta`  | Same upload keys as `website`; compose id / webhook from `BONDERY_OPS_DOKPLOY_STAGING_WEBSITE_*` in production Infisical; app secret values from Infisical **staging** when `deployment=beta`                                                                                                                                                                                        |
| `services`      | All `deploy/bondery/.env.example` manifest keys except `BONDERY_INFRA_GIT_SHA`, `BONDERY_INFRA_VERSION`, `BONDERY_PRIVATE_S3_ENDPOINT`, `BONDERY_PUBLIC_STORAGE_URL` (compose derives storage URL from `BONDERY_INFRA_STORAGE_DOMAIN`; image pin stays in the Dokploy UI). `BONDERY_INFRA_TRAEFIK_PREFIX` syncs from Infisical (`bondery` in production, `bondery-beta` in staging). |
| `services-beta` | Same upload keys as `services`; compose id / webhook from `BONDERY_OPS_DOKPLOY_STAGING_SERVICES_*` in production Infisical; app secret values from Infisical **staging** when `deployment=beta`                                                                                                                                                                                      |
| `plausible`     | `BONDERY_INFRA_PLAUSIBLE_DOMAIN`, `BONDERY_PRIVATE_PLAUSIBLE_SECRET_KEY_BASE`, `BONDERY_PRIVATE_PLAUSIBLE_TOTP_VAULT_KEY`, `BONDERY_PRIVATE_PLAUSIBLE_POSTGRES_PASSWORD`, `BONDERY_INFRA_PLAUSIBLE_DISABLE_REGISTRATION` (optional)                                                                                                                                                  |

**Ops checklist:**

1. Identity `f8b9e69d-bc32-4066-ad99-8ad6ecff2d21` — **read** on **production** (in addition to staging).
2. OIDC subject covers `sync-dokploy-env.yml`.
3. First run with `dry_run: true` per target — verify upload keys (no `BONDERY_OPS_*` connection keys).
4. `dry_run: false` — backup Dokploy env before first live sync; SHA / version stay in Dokploy UI. Website image tag syncs from Infisical.

Release and deploy workflows read Dokploy webhook URLs from **production Infisical** (OIDC).
