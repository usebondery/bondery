---
name: bondery-release
description: >
  Bondery release operator runbook — RC then production CalVer, extension gates,
  unified vX.Y.Z tags, Dokploy BONDERY_INFRA_VERSION pin, rollback, and hotfix sequencing.
  Use when cutting a monthly or patch release, tagging vX.Y.Z-rc.N or vX.Y.Z,
  pinning product version, promoting to production, or rolling back.
metadata:
  version: "1.0.0"
  namespace: bondery
---

# Bondery Release

## When to use

- Cutting a named RC (`X.Y.Z-rc.N`) then a production CalVer (`X.Y.Z`)
- Tagging `vX.Y.Z-rc.N` (GitHub prerelease + staging zip) or `vX.Y.Z` (CWS + production images)
- Setting `BONDERY_INFRA_VERSION` in Dokploy after a tested production deploy
- Rolling back production or self-host pins (paired api + webapp)
- Coordinating Chrome extension publish before production containers

## When not to use

- Changelog wording or version math — use `bondery-changelog`
- CI workflow YAML or tag semantics detail — use [`.github/workflows/README.md`](../../../.github/workflows/README.md)
- Pre-merge quality gates on a PR — use `bondery-verification-loop`
- Post-push CI triage — use Cursor `babysit` skill
- API compatibility policy — use `bondery-api` → `references/versioning.md`

## Non-negotiables

1. **`:sha-<short>` must exist on `main`** before `vX.Y.Z` or `vX.Y.Z-rc.N` — merge first; [`stage-images.yml`](../../../.github/workflows/stage-images.yml) builds `:sha` on every main push. Named RC cuts also tag `:X.Y.Z-rc.N` and `:beta`. `:beta` moves only on **named RC cuts**, not on the RC git tag.
2. **Product tags name artifacts, they do not rebuild** — [`rc-release.yml`](../../../.github/workflows/rc-release.yml) **verifies** `:sha-<short>`, `:X.Y.Z-rc.N`, and `:beta` share one digest (it does not retag). [`release.yml`](../../../.github/workflows/release.yml) **promotes** the highest named `:X.Y.Z-rc.N` digest to `:X.Y.Z`, then after smoke + CWS gate `:production` and `:latest`. Drop-rc is changelog / `package.json` / CWS — not the container source. Do not use `sha-${GITHUB_SHA}` of the `vX.Y.Z` tag.
3. **Extension gate (production):** do not approve `production-containers` or update Dokploy until the user confirms the Chrome Web Store listing is live. CWS runs on `vX.Y.Z` only — never on RC tags.
4. **`release` moves before the tag.** `release.yml` rejects a `vX.Y.Z` tag whose commit is not on `release`. That push is **not** extension-gated: it deploys the marketing website ([`deploy-website.yml`](../../../.github/workflows/deploy-website.yml)) and, when `deploy/plausible/**` changed, Plausible. It does not deploy the product app.
5. **Pin `BONDERY_INFRA_VERSION`** to production **`X.Y.Z` only** — never an RC string. `release.yml` sets it in Dokploy through the Dokploy API before it redeploys (`deploy_production`), and `sync-version` stamps it into `.env.example` and the compose image defaults. Pins **both** api and webapp; they deploy together. The floating `:production` tag is never the deploy source. RC is not a self-host channel.
6. **A release is one unit** — one smoke runs api and webapp together behind a real Traefik. No component moves to `:production`, and nothing deploys, unless the whole release passed. The same smoke gates every RC before `:beta` moves, so beta is a real rehearsal.
7. **`MIN_EXTENSION_VERSION` never exceeds the live Chrome Web Store version.** It derives from `scripts/pkg/live-extension-version.json`, not from git tags. After the listing is live, run `pnpm run release:record-extension X.Y.Z` and `pnpm run sync-version`.
8. **Beta and production secrets never mix.** Beta deploys and syncs read only Infisical **staging**, the Dokploy host, API key and compose ids included. Production ones read only Infisical **production**. Never point a beta job at production to fill a missing key: add the key to staging.
9. **Autodeploy stays off** on the production app, the beta app and both website apps. CI deploys them through the Dokploy API. Plausible is the exception: its Autodeploy stays on.
10. **Release pull requests use their own templates.** [release-pull-requests.md](references/release-pull-requests.md) has the draft command. A cut contains version numbers only (plus the dated changelog for production).
11. **Open beta boxes: stop and ask.** Before a production cut, read the "Test on beta" list of every RC of that version. If a box is open, show it to the user and wait for the answer. CI does not block on it, so an urgent fix can still ship.
12. **CI truth:** [`.github/workflows/README.md`](../../../.github/workflows/README.md) overrides remembered release folklore.

## Related skills and docs

| Concern                                                     | Owner                                                                                                                                                                                                          |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Version scheme, `Unreleased` → dated section                | [`bondery-changelog`](../bondery-changelog/SKILL.md)                                                                                                                                                           |
| Public roadmap state updates (Ready for Release → Released) | [`bondery-roadmap`](../bondery-roadmap/SKILL.md)                                                                                                                                                               |
| CI triggers, Docker channels, promote semantics             | [`.github/workflows/README.md`](../../../.github/workflows/README.md)                                                                                                                                          |
| Execute file edits and commits                              | Cursor implementer agent                                                                                                                                                                                       |
| Watch `release-*` / `deploy-website` CI                     | Cursor babysit skill                                                                                                                                                                                           |
| Extension local dev / OAuth / listing graphics              | [`bondery-chrome-extension`](../bondery-chrome-extension/SKILL.md); [`apps/chrome-extension/README.md`](../../../apps/chrome-extension/README.md); [OAuth workflow](../../workflows/CHROME-EXTENSION-OAUTH.md) |
| Release blog post                                           | [`.agents/workflows/blog/BLOG-POST.md`](../../workflows/blog/BLOG-POST.md)                                                                                                                                     |

## Decision tree

| Task                                              | Read                                                                                      |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Pre-release bumps, openapi, build on `main`       | [references/prerequisites.md](references/prerequisites.md)                                |
| Order of RC → production tag → CWS → containers   | [references/sequencing-and-gates.md](references/sequencing-and-gates.md)                  |
| Write the pull request of an RC or production cut | [references/release-pull-requests.md](references/release-pull-requests.md)                |
| What GitHub runs on push/tag (operator view)      | [references/ci-triggers.md](references/ci-triggers.md)                                    |
| Manifest pins, Dokploy product stack              | [references/dokploy-pins.md](references/dokploy-pins.md)                                  |
| CWS wait/reject, staging zip sideload             | [references/extension.md](references/extension.md)                                        |
| Hotfix or production rollback                     | [references/rollback-hotfix.md](references/rollback-hotfix.md)                            |
| Blog, Discord, Reddit after deploy                | [references/post-release.md](references/post-release.md)                                  |
| Calculate `X.Y.Z`, cut changelog                  | [bondery-changelog versioning](../bondery-changelog/references/versioning-and-release.md) |

Full index: [references/README.md](references/README.md).

## Release operator checklist

- [ ] `pnpm check` and `pnpm run check:versions` pass on the release branch before the first push
- [ ] Target RC cut merged to `main`; `stage-images` produced `:sha-<short>` + `:X.Y.Z-rc.N` + `:beta`; `vX.Y.Z-rc.N` verify succeeded
- [ ] Beta runs the RC: `deploy_beta_services` and `deploy_beta_website` succeeded, **and** the beta containers run `X.Y.Z-rc.N` ([how to check](references/sequencing-and-gates.md#check-beta-before-production)). Do not start production before that
- [ ] After RC verify succeeds: run the issue follow-up dry run for that RC via [`.agents/skills/bondery-github-issues/scripts/issue-follow-up.mjs`](../bondery-github-issues/scripts/issue-follow-up.mjs) ([`bondery-github-issues`](../bondery-github-issues/SKILL.md)). Read each printed comment; ask the operator before any `--post`. Do not post as an unattended checklist step.
- [ ] Beta runs the RC: every box in "Test on beta" of the RC pull request is ticked or reported to the user, and "Beta result" is filled in
- [ ] Production drop-`-rc` prerequisites on `main` complete ([prerequisites.md](references/prerequisites.md))
- [ ] Changelog dated section cut (`bondery-changelog`) for production only
- [ ] Drop-`-rc` commit pushed to `release` **before** the tag; website deploy succeeded
- [ ] `vX.Y.Z` tagged; CWS job succeeded; **user confirmed CWS live** before approving `production-containers`
- [ ] `deploy_production` succeeded: Dokploy holds `BONDERY_INFRA_VERSION=X.Y.Z` and api + webapp redeployed together
- [ ] Live extension recorded: `pnpm run release:record-extension X.Y.Z`, then `pnpm run sync-version` (next PR)
- [ ] Manual smoke: login + one authenticated mutation on product stack
- [ ] After production checklist passes: run the production issue follow-up dry run ([`bondery-github-issues`](../bondery-github-issues/SKILL.md), same script). Ask before each comment and before each close; use `--post` only with explicit approval.
- [ ] ROADMAP cards updated (Ready for Release → Released) per [`bondery-roadmap`](../bondery-roadmap/SKILL.md)
- [ ] Post-release comms if monthly release ([post-release.md](references/post-release.md))
