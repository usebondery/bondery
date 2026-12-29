# Sequencing and gates

## End-to-end order

```text
PR → verify → merge main → stage-images (:sha; on a named RC cut: whole-release smoke, then :X.Y.Z-rc.N + :beta + Dokploy beta)
→ RC (optional): package X.Y.Z-rc.N → tag vX.Y.Z-rc.N → verify digests + GitHub prerelease + staging zip
→ STOP until beta runs the RC (see "Check beta before production")
→ production: drop -rc, dated changelog, sync-version
→ merge main → :sha only (unused for GA containers)
→ git push origin main:release  (required before the tag; deploys the website, and Plausible when its files changed)
→ git tag vX.Y.Z → validate (tag commit on release) (MIN_EXTENSION_VERSION <= live) → CWS + promote last :X.Y.Z-rc.N → :X.Y.Z (api and webapp)
→ ONE smoke of the whole release (api + webapp, real Traefik)
→ STOP until user confirms Chrome Web Store listing is live
→ approve production-containers → :production + :latest for both components
→ deploy_production pins BONDERY_INFRA_VERSION=X.Y.Z in Dokploy, then deploys through the Dokploy API (never "either component")
→ record the live extension version: pnpm run release:record-extension X.Y.Z, then sync-version
→ post-release comms (monthly)
```

## Check beta before production

A green tag run is not enough: `rc-release.yml` compares image digests and does not look at beta. After every RC cut:

1. In the `stage-images` run of the RC commit, `deploy_beta_services` and `deploy_beta_website` succeeded. They only **start** the deploy, so a green job does not prove that beta runs it.
2. The beta containers run the RC. On the server, the `api:beta` and `webapp:beta` lines must both show `X.Y.Z-rc.N`:

   ```bash
   docker ps --format '{{.Image}} {{.Label "org.opencontainers.image.version"}}' | grep usebondery/
   ```

   Without server access, open the beta app in Dokploy: its newest deployment is titled `CI <first 7 characters of the RC commit>` and is done.
3. `https://api.beta.usebondery.com/health/ready` answers `"status":"ok"`. Do not use its version: beta always reports `beta`, for every RC.
4. Do the "Test on beta" list of the RC pull request, tick the boxes there and fill in "Beta result". The pull request is already merged, and its description stays editable.
5. If a box stays open, the agent stops and asks the user before the production cut. See [release-pull-requests.md](release-pull-requests.md#open-boxes).

If beta still shows the old version after a few minutes, read the deployment log in Dokploy. Production uses the same deploy path, so do not go on until beta works.

## Critical ordering rule

**When shipping a production tag:** [`release.yml`](../../../../.github/workflows/release.yml) always runs CWS. Do not approve `production-containers` or update Dokploy until the user **explicitly confirms** the extension is live in the Chrome Web Store.

RC tags (`vX.Y.Z-rc.N`) never run CWS and never touch production-containers.

Agents must **stop and ask** after the production tag's CWS job until the user confirms CWS approval.

Before you push `release` or the tag, check that both locks hold:

1. The `production-containers` environment has a required reviewer. Without one the gate passes by itself: `gh api repos/usebondery/bondery/environments/production-containers --jq .protection_rules`.
2. Autodeploy is off on the Dokploy production product app. With it on, the push to `release` deploys the new compose file at once. CI turns it off in each release, but only after that push.

The approval is also the moment for a fresh database and storage backup.

## Extension unchanged

A `package.json` version bump still publishes the extension on `vX.Y.Z` (store listing stays current). There is no skip-CWS path on a production tag.

For infra-only work that must not touch the store, do not cut `vX.Y.Z` until you intend to publish.

## Push to `release`

The push is **not** extension-gated. On a production release it comes **before** the tag: `shared-release-validate.yml` rejects a tag whose commit is not on `release`.

```bash
git push origin main:release
```

It triggers [`deploy-website.yml`](../../../../.github/workflows/deploy-website.yml) when website-related paths changed. The workflow promotes `website:sha-<short>` → `:production` and `:latest` when the image exists on `main`; otherwise it builds. No per-service `website-X.Y.Z` tag.

It also deploys **Plausible** when `deploy/plausible/**` changed, through Dokploy Autodeploy and with no CI check. Look first with `git diff --stat origin/release origin/main -- deploy/plausible`, and follow the upgrade steps in [`deploy/plausible/README.md`](../../../../deploy/plausible/README.md).

It does **not** deploy the product app.

Between releases you may push `main` to `release` for a website or Plausible change without a tag and without waiting on Chrome Web Store review.

## Product container tags

After the production commit is on `main` **and** on `release`:

```bash
git tag vX.Y.Z
git push origin vX.Y.Z
```

The tag names the production channel. GA containers come from the last named `:X.Y.Z-rc.N` digest (must equal the RC-cut `:sha-<short>`). See [ci-triggers.md](ci-triggers.md).

Do **not** use leftover `api-X.Y.Z` / `webapp-X.Y.Z` / `ext-X.Y.Z` tags.

## Human approval before production refs

| Action                                             | Who approves                      |
| -------------------------------------------------- | --------------------------------- |
| `git push origin main:release`                     | Human (agent proposes commands)   |
| `git push origin vX.Y.Z` / `vX.Y.Z-rc.N`           | Human                             |
| Approve `production-containers`                    | Human, after CWS live             |
| Dokploy pin + deploy in a release                  | CI, after `production-containers` |
| Dokploy pin + Deploy by hand (rollback)            | Human                             |
| `force_rebuild: true` on release workflow dispatch | Human                             |
| `source: tag-sha` on release workflow dispatch     | Human (explicit no-RC hotfix)     |

## Release smoke failure decision tree

Use this when release smoke fails — fix the right layer, not the symptom.

```text
pre_start exits non-zero (e.g. ERR_MODULE_NOT_FOUND)
  → Image packaging / Dockerfile (workspace packages not resolvable at runtime)
  → Fix Dockerfile; re-tag or force_rebuild; do NOT override pre_start in smoke scripts

promote fails "no named RC" / digest mismatch
  → stage-images did not tag :X.Y.Z-rc.N on the RC cut, or the RC git tag is on the wrong commit
  → Cut/tag an RC, or retry-promote with source: tag-sha / force_rebuild (named inputs only)

promote fails "no sha-* image" (tag-sha hotfix)
  → stage-images did not build that commit (path filter skip or failed build)
  → Move tag to a built SHA, or push a commit that triggers stage-images, or force_rebuild

health check fails after pre_start succeeds
  → Runtime env / DB / SeaweedFS / secrets — not the image build path

PR green but release smoke fails on image
  → Before Phase 1 guardrails: api/webapp images were not built on PR
  → After guardrails: check whether path filters skipped the docker build job
```

### Tag commit requirements

1. Production tags must be on `release` (enforced by [`shared-release-validate.yml`](../../../../.github/workflows/shared-release-validate.yml)). RC tags do **not** require `origin/release`.
2. `ghcr.io/usebondery/api:X.Y.Z-rc.N` (and webapp) must exist — `stage-images` built the RC cut on `main`, and its digest equals `:sha-<7char>` of that cut.
3. Deploy-only or Dockerfile-fix commit after tag → `force_rebuild: true`, or explicit `source: tag-sha` if promoting the drop-rc `:sha`.

### Smoke contract

- Smoke checks out the **tag ref** for compose/scripts.
- Smoke runs the **full** compose `pre_start` hooks — no overrides.
- Image fixes ship via Dockerfile + re-tag or `force_rebuild`, not smoke script hacks on `main`.

## Sequencing checklist

- [ ] Prerequisites on `main` complete
- [ ] `stage-images` succeeded on the RC cut (`:X.Y.Z-rc.N` for api and webapp)
- [ ] The beta containers run `X.Y.Z-rc.N`
- [ ] Production commit pushed to `release` before the tag
- [ ] Production: CWS live confirmed before `production-containers`
- [ ] CI green on release workflows (use babysit if needed)
