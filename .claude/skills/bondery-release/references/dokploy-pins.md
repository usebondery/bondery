# Dokploy pins and env examples

Production and self-host run **`BONDERY_INFRA_VERSION=X.Y.Z`** (never floating `:production`, never an RC string) so api and webapp move together. `release.yml` sets it on the Dokploy production Compose app through the Dokploy API (`deploy/scripts/pin-dokploy-version.mjs`) before it redeploys, and `sync-version` stamps the same version as the image default in the compose files, so a checkout of `vX.Y.Z` runs `X.Y.Z`. RC tags exist on GHCR but are **not** a self-host channel.

## Version pin source

`BONDERY_INFRA_VERSION` in [`deploy/bondery/.env.example`](../../../../deploy/bondery/.env.example) is generated from the **last production CalVer** — root `package.json` when that version is clean `X.Y.Z`, or the previous production git tag while the repo is on `X.Y.Z-rc.N`. It is not a duplicate field in [`packages/helpers/src/env/manifest.ts`](../../../../packages/helpers/src/env/manifest.ts).

Run `pnpm run sync-version` on release prep — it propagates the root version to workspace packages and mobile native fields, writes `MIN_EXTENSION_VERSION` (from the live extension record, see [prerequisites.md](prerequisites.md)), stamps the compose image default, then runs `env:sync` to regenerate examples without writing RC into `.env.example`.

For the marketing website ops stack, set `opsExample.value` on:

- `BONDERY_INFRA_WEBSITE_IMAGE_TAG`

## Regenerate deploy examples

```bash
pnpm run sync-version
# or after manifest / version edits:
pnpm run env:sync
```

[`deploy/bondery/.env.example`](../../../../deploy/bondery/.env.example) includes:

```env
# BONDERY_INFRA_VERSION=X.Y.Z
```

[`deploy/ops/.env.example`](../../../../deploy/ops/.env.example) may include:

```env
# BONDERY_INFRA_WEBSITE_IMAGE_TAG=X.Y.Z
```

## Dokploy redeploy

| Stack                  | Compose path     | Dokploy app |
| ---------------------- | ---------------- | ----------- |
| Product (api + webapp) | `deploy/bondery` | Product app |
| Marketing website      | `deploy/ops`     | Website app |

In a release, **do nothing in Dokploy**. After the `production-containers` approval, `deploy_production` sets `BONDERY_INFRA_VERSION=X.Y.Z`, reads it back and deploys api and webapp together through the Dokploy API.

Set the version by hand only for a [rollback](rollback-hotfix.md#production-rollback-product-stack).

Do not roll back or upgrade api/webapp independently in production.

Website is a separate Dokploy app (`deploy/ops`). Omit `BONDERY_INFRA_WEBSITE_IMAGE_TAG` for floating `:production`, or pin for rollback.

Staging may pin `:beta` or a named RC (`1.9.1-rc.1`). `:beta` moves only on named RC cuts, not every merge to `main`.

## Record rollback version

Before changing pins, note the previous `BONDERY_INFRA_VERSION` in the PR or release notes. For website, note the previous `BONDERY_INFRA_WEBSITE_IMAGE_TAG` (or `:production`). See [rollback-hotfix.md](rollback-hotfix.md).

## Pins checklist

- [ ] `BONDERY_INFRA_VERSION` is production CalVer that passed CI smoke — never `X.Y.Z-rc.N`
- [ ] `pnpm run sync-version` (or `env:sync`) run after manifest or version edit
- [ ] `deploy/bondery/.env.example` committed
- [ ] `deploy_production` succeeded: it pinned the version and deployed api + webapp together
