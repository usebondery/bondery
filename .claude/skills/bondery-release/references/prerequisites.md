# Prerequisites on `main`

Complete version machinery on `main` **before** tagging. Named RCs do not need a dated changelog; production CalVer does.

## Identity

| Channel         | Root `package.json`  | Git tag       | GHCR                                 | GitHub Release                       |
| --------------- | -------------------- | ------------- | ------------------------------------ | ------------------------------------ |
| Everyday `main` | last RC or last prod | none          | `:sha-<short>` only                  | none                                 |
| Beta / RC       | `X.Y.Z-rc.N` (N ≥ 1) | `vX.Y.Z-rc.N` | `:X.Y.Z-rc.N` + `:beta`              | **prerelease**, **with** staging zip |
| Production      | `X.Y.Z`              | `vX.Y.Z`      | `:X.Y.Z` + `:production` + `:latest` | **not** prerelease, **no** zip       |

Spelling is SemVer `1.9.1-rc.1` (not `1.9.1.rc-1`). Forbid `rc.0`. Chrome maps RC to `manifest.version` `1.9.1.N` plus `version_name` `1.9.1-rc.1`.

Production promote retags the **highest named RC image** `:X.Y.Z-rc.N` as `:X.Y.Z`. Drop-rc is changelog / `package.json` / CWS — not a new container digest.

## 1. Bump version numbers

Bump root [`package.json`](../../../../package.json) `version`, then propagate:

```bash
pnpm run sync-version
```

This updates all workspace `package.json` files (npm may be `X.Y.Z-rc.N`), keeps **mobile native** fields as 3-part CalVer (`X.Y.Z` — iOS/Android cannot take `-rc.N`), writes `MIN_EXTENSION_VERSION` from the **live extension record** (`scripts/pkg/live-extension-version.json`), stamps the compose image default tag with the production pin, and regenerates env examples. `deploy/bondery/.env.example` `BONDERY_INFRA_VERSION` stays last production `X.Y.Z` (never RC).

Need tags locally: `git fetch --tags` (the compose stamp and `.env.example` pin read the production tags).

Version math and changelog cut: [`bondery-changelog` versioning](../../bondery-changelog/references/versioning-and-release.md).

## 2. Minimum extension version

`MIN_EXTENSION_VERSION` in [`packages/helpers/src/globals/paths.ts`](../../../../packages/helpers/src/globals/paths.ts) is **generated** by `sync-version` from `scripts/pkg/live-extension-version.json`, the extension version live in the Chrome Web Store. It is never derived from a git tag, because a tag can exist for a release that never shipped (`v1.11.3`): a MIN above the live version answers 426 to every installed extension. Always 3-part. Do not hand-edit. Never bake Chrome 4-part into the 426 floor.

**Invariant:** MIN never exceeds the live store version. `check:versions` fails when MIN is above the record, and `shared-release-validate.yml` fails a release when MIN or the record is above the newest published (non-draft, non-prerelease) GitHub release. After the listing is live, record it with `pnpm run release:record-extension X.Y.Z`, then `pnpm run sync-version`. A stale record is safe: MIN only trails.

The public manifest `latestVersion` is the current **production** CalVer (root version on a production package; previous production while on RC) for a non-blocking update banner. 426 stays on MIN.

## 3. Product changelog (production only)

Cut the changelog per [`bondery-changelog` versioning](../../bondery-changelog/references/versioning-and-release.md): create `docs/changelog/X.Y.Z.mdx`, prepend `"X.Y.Z"` to `docs/changelog/meta.json`, and reset `docs/changelog/unreleased.mdx`. Follow [`bondery-changelog` format](../../bondery-changelog/references/format.md).

RC cuts on `chore/release-*` must **not** require `X.Y.Z-rc.N.mdx`.

## 4. OpenAPI spec

```bash
pnpm run generate:openapi
```

Commit generated output so API docs and clients stay in sync.

## 5. Build and verify

Run `pnpm check` on the release branch before the first push. It mirrors the pull-request gates: Biome, env sync, docs, OpenAPI, schema contracts, types, translations, API errors, and API sync tests. It does not run `check:versions`. It does not build Docker images.

```bash
pnpm check
pnpm run check:versions
pnpm run build
```

Or run `bondery-verification-loop` for the release-scoped diff. Fix failures before proceeding.

## 6. Commit to `main`

Commit prerequisites as one or more logical commits on `main` (often via a `chore/release-X.Y.Z` PR). Merge PRs first so `stage-images` can build `:sha-<short>` for the release commit.

## Operator flow

**Cut beta `X.Y.Z-rc.1`**

1. Branch `chore/release-X.Y.Z`, set root version `X.Y.Z-rc.1`, `pnpm run sync-version`.
2. Run `pnpm check` and `pnpm run check:versions` before the first push.
3. Open the pull request with the [RC template](release-pull-requests.md). Merge to `main` → `stage-images` → `:sha` + `:beta` + `:X.Y.Z-rc.1`.
4. `git tag vX.Y.Z-rc.1 && git push` → verify `:sha` / `:rc.1` / `:beta` digests + GitHub prerelease + staging zip.
5. [Check that beta runs the RC](sequencing-and-gates.md#check-beta-before-production).
6. Beta patch: `X.Y.Z-rc.2`, repeat.

**Cut production `X.Y.Z`**

1. PR with the [production template](release-pull-requests.md): `X.Y.Z-rc.N` → `X.Y.Z`, dated changelog, `sync-version` (MIN = live extension record). Run `pnpm check` before the first push.
2. Merge → `:sha` only (does not move `:beta`; drop-rc is not the GA container).
3. `git push origin main:release` → website deploy. The tag check needs the commit on `release`.
4. `git tag vX.Y.Z` → promote last `:X.Y.Z-rc.N` → `:X.Y.Z` then `:production` + `:latest` after smoke/CWS, CWS CRX rebuild, GitHub release without zip.
5. Approve `production-containers` after CWS is published. CI then pins the version and deploys.

```bash
git push origin main:release
git tag vX.Y.Z
git push origin vX.Y.Z
```

Production releases use unified `vX.Y.Z` tags only (`release.yml`). RC tags use [`rc-release.yml`](../../../../.github/workflows/rc-release.yml).

## Prerequisites checklist

- [ ] `pnpm check` passes before the first push
- [ ] `pnpm run sync-version` and `pnpm run check:versions` pass
- [ ] `MIN_EXTENSION_VERSION` comes from the live extension record (via `sync-version`), is not hand-edited, and is not above the newest published release
- [ ] Production: `docs/changelog/X.Y.Z.mdx` created; `"X.Y.Z"` prepended to `docs/changelog/meta.json`; fresh `Unreleased` in `unreleased.mdx`
- [ ] OpenAPI generated and committed
- [ ] `pnpm run build` (or verification loop) passes
- [ ] Changes merged on `main`
- [ ] `stage-images` green on the **RC cut** (named `:X.Y.Z-rc.N` exists for api and webapp)
