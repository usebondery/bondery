# CI triggers (operator view)

**Source of truth:** [`.github/workflows/README.md`](../../../../.github/workflows/README.md)

This file interprets CI for release captains. If anything conflicts, trust the workflows README.

## Pipeline layers

| Phase             | Trigger           | Workflow                                  | Operator outcome                                                                                                                                                                                                                                                                                                                                                        |
| ----------------- | ----------------- | ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PR checks         | `pull_request`    | `verify.yml`                              | `contract` (+ `check:versions`) + path-filtered `website-build`                                                                                                                                                                                                                                                                                                         |
| Stage artifacts   | push `main`       | `stage-images.yml`                        | `:sha-<short>` always. Named RC cut: whole-release smoke on `:sha`, then `:X.Y.Z-rc.N` + `:beta` + Dokploy beta (a failed smoke moves nothing)                                                                                                                                                                                                                          |
| Website CD        | push `release`    | `deploy-website.yml`                      | Promote `:sha` → `:production` or build fallback; smoke; Dokploy API deploy                                                                                                                                                                                                                                                                                             |
| **RC**            | tag `vX.Y.Z-rc.N` | `rc-release.yml`                          | Prerelease + staging zip; **verify** `:sha` / `:X.Y.Z-rc.N` / `:beta` digests match; **no CWS**; does not retag `:beta`                                                                                                                                                                                                                                                 |
| **Production**    | tag `vX.Y.Z`      | `release.yml`                             | Draft then publish GitHub release (no extension zip; the OpenAI plugin zip is attached); promote last named `:X.Y.Z-rc.N` → `:X.Y.Z`; ONE smoke of api + webapp together; **always CWS**; `:production` + `:latest` for both after the gate; pin `BONDERY_INFRA_VERSION` + deploy only when both are ready                                                              |
| **Claude plugin** | tag `vX.Y.Z`      | `publish-claude-plugin.yml`               | Fast-forward `claude-plugin` to the tag commit when `llm-plugins/claude` changed (version field ignored); green skip otherwise                                                                                                                                                                                                                                          |
| **OpenAI plugin** | tag `vX.Y.Z`      | `release.yml` job `release_openai_plugin` | Builds and verifies the OpenAI plugin ZIP, then attaches `bondery-openai-plugin-X.Y.Z.zip` to the draft GitHub release. The job summary says whether plugin content changed. A human submits the ZIP in the portal. RC tags run the same job as a rehearsal in `rc-release.yml`: artifact only, never a release asset. The job never gates deploy, promote, or finalize |

`release.yml` still matches `v*.*.*` (includes RC tags) but **skips** refs containing `-rc.`. Do not loosen `shared-release-validate.yml` `^v[0-9]+\.[0-9]+\.[0-9]+$`. `publish-claude-plugin.yml` skips RC refs the same way, so only production tags may move `claude-plugin`.

Both packages are generated from `llm-plugins/src/plugin.config.json`. OpenAI has no git ref, so the ZIP on the GitHub release is the artifact. A failed ZIP job does not block the release. Re-run `shared-release-openai-plugin.yml` with the production tag and `publish` true.

## Promote-first semantics

Release tags **do not rebuild by default**.

- Named RC **merge to `main`** (`stage-images`, `is_rc_cut`) builds `:sha-<short>`, smokes the whole release on it (`smoke_rc`), and only then tags `:X.Y.Z-rc.N` and `:beta` (same digest). Push `vX.Y.Z-rc.N` after that run is green.
- `vX.Y.Z-rc.N` **verifies** those three digests match the tag commit. It does not retag `:beta`.
- `vX.Y.Z` **promotes** the highest named `:X.Y.Z-rc.N` digest to `:X.Y.Z` (that digest must equal the RC-cut `:sha-<short>`). After the whole-release smoke + CWS `production-containers` gate, `:production` and `:latest` for both components, then the Dokploy pin and deploy. Drop-rc git commit is changelog / `package.json` / CWS — not the container source.

**Requirement:** the RC-cut commit must have `:sha-<short>` from `stage-images` on `main`. Production tags also must be on `release`. RC tags do not require `origin/release`.

**CI recovery:** `workflow_dispatch` on `release.yml` with `mode: retry-promote` (not operator hotfix). Default `source: rc` (last named RC digest; missing RC fails). `source: tag-sha` promotes the production tag commit `:sha-*` (explicit no-RC hotfix). Optional `force_rebuild: true` rebuilds from source.

## Website on `release`

[`deploy-website.yml`](../../../../.github/workflows/deploy-website.yml):

1. Checks whether `website:sha-<short>` exists on GHCR.
2. If yes — promotes to `:production` (no full rebuild).
3. If no — `shared-docker-build-push` fallback.
4. Smoke, then deploy through the Dokploy API.

## Smoke

- **Unified production release:** ONE smoke (`smoke_release` in `release.yml`) runs api and webapp together at `X.Y.Z`, behind a real Traefik. No component is smoked or promoted alone.
- **RC cut:** `smoke_rc` in `stage-images.yml` runs the same smoke on the `:sha-<short>` images before `:beta` moves.
- **Website:** smoke runs inside `deploy-website.yml`.
- **Manual drill:** `smoke-bondery-stack.yml` (`workflow_dispatch`).

## Dokploy deploys

CI starts every deploy through the Dokploy API, with the API key and compose ids from Infisical (OIDC): **staging** for the beta apps, **production** for the others.

| Dokploy app              | Workflow                                                                      |
| ------------------------ | ----------------------------------------------------------------------------- |
| Production product       | `release.yml` `deploy_production`, after the `production-containers` approval |
| Production website       | `deploy-website.yml`, after its smoke                                         |
| Beta product and website | `stage-images.yml` on named RC cuts                                           |

Autodeploy is off on all four, and CI turns it off before each deploy. An RC therefore rehearses the production deploy path on beta: check `deploy_beta_services` before you promote.

**Extension CI:** production Infisical + CWS on `vX.Y.Z`; staging Infisical + zip on `vX.Y.Z-rc.N`. `PRIVATE_CHROME_*` signing keys remain GitHub secrets (production CRX only).

## Watching CI

After pushing `vX.Y.Z`, `vX.Y.Z-rc.N`, or `release`, use the Cursor **babysit** skill to triage failed checks. Common failures:

- Promote failed — named RC image missing or digest mismatch (cut/tag an RC first, or `retry-promote` with `source: tag-sha` / `force_rebuild`)
- Smoke failed — inspect workflow logs; do not update Dokploy `BONDERY_INFRA_VERSION` until green
- Extension gate — approve `production-containers` only after CWS is live
