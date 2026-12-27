---
name: bondery-verification-loop
description: >
  Risk-proportional verification for Bondery monorepo changes. Maps changed files to
  npm workspaces and shared-package consumers, runs the fastest relevant lint, type,
  policy, test, contract, build, and runtime checks, then reviews staged and unstaged
  diffs without requiring commits. Use after implementing or refactoring, before handoff
  or a PR, when asked to verify/test/check changes, or when deciding which Bondery
  quality gates apply.
metadata:
  version: "1.0.0"
  namespace: bondery
---

# Bondery Verification Loop

## When to use

- After implementing a feature, bug fix, or refactor
- Before handoff, PR, or marking a Plane task done
- When the user asks to verify, test, validate, or check work
- When unsure which `pnpm run` gates apply to the current diff

## Fresh package `dist`

Packages resolve to `dist` for types and for Node scripts. After you change `packages/*`, or after a branch switch or another agent's edit, `dist` is stale and checks report errors that are not in the source. `pnpm run check:changed` compiles every package first. Before any manual generator or type check, run `pnpm run build:packages` (turbo cache makes it cheap). Never use plain `pnpm install` to refresh it.

## When not to use

- Architecture-only planning — write `→ verify:` steps instead (see `references/risk-and-reporting.md`)
- Deep security review — use `bondery-security`
- Legal/subprocessor reconciliation — use `bondery-legal`
- Post-push CI triage — use Cursor `babysit` skill
- Pull request title and body — use `bondery-pull-requests`
- Dependency upgrade matrices — use `.agents/workflows/chores/UPGRADE-PACKAGES.md`

## Non-negotiables

1. **Define success criteria first** — each item maps to a command or explicit manual check (`bondery-core` AGENTS.md §4).
2. **Scope to the diff** — inspect changed, staged, and untracked files; never assume `HEAD~1`.
3. **Fast checks first** — `pnpm run check:changed` (Biome `--write` on changed files, never `.`) before full-repo gates.
4. **Risk expands scope** — shared packages, auth, migrations, and contracts pull in consumer checks.
5. **Loop until pass** — fix failures, re-run the failed gate, repeat.
6. **Report honestly** — list skipped checks, blockers, generated drift, and residual risk.
7. **Read-only by default** — do not stage, commit, or amend unless the user explicitly asked.
8. **Domain rules stay in owner skills** — complete linked checklists; do not duplicate them here.
9. **Prefer GritQL for a one-file AST rule** — add a plugin in `biome/plugins/`. Do not add a `scripts/check` script for a pattern GritQL can match. See `references/adding-a-check.md`.

## Workflow

1. **Scope** — `git status --short`, `git diff`, `git diff --cached` (or session edits if Git unavailable).
2. **Classify risk** — low / standard / high (see `references/risk-and-reporting.md`).
3. **Fast path** — `git diff --check`; `pnpm run check:changed` (Biome `--write` on the changed files only).
4. **Workspace gates** — `check:types` and targeted `test:*` for every touched app/package.
5. **Boundary gates** — contracts, OpenAPI, i18n, security, migrations, mobile sync, builds — only when those boundaries changed.
6. **Review** — re-run failures; inspect generated artifacts; produce the report format in `references/risk-and-reporting.md`.

Use event-driven checkpoints (after a coherent unit of work, before handoff) — not a fixed time interval.

## Decision tree

| Task                                          | Read                                                                                       |
| --------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Success criteria, risk tiers, report format   | [references/risk-and-reporting.md](references/risk-and-reporting.md)                       |
| Path → workspace → commands                   | [references/change-to-checks.md](references/change-to-checks.md)                           |
| Adding a Biome rule, script, hook, or CI gate | [references/adding-a-check.md](references/adding-a-check.md)                               |
| CI parity, tiers, prerequisites, gaps         | [references/ci-parity.md](references/ci-parity.md)                                         |
| API contract checklist                        | [../../bondery-api/SKILL.md](../../bondery-api/SKILL.md)                                   |
| Security commands                             | [../../bondery-security/SKILL.md](../../bondery-security/SKILL.md) § Verification commands |
| E2E / Playwright                              | [../../bondery-e2e-tests/SKILL.md](../../bondery-e2e-tests/SKILL.md)                       |
| Monorepo boundaries                           | [../../bondery-core/SKILL.md](../../bondery-core/SKILL.md)                                 |
| UX / i18n display                             | [../../bondery-ux/SKILL.md](../../bondery-ux/SKILL.md)                                     |

Full index: [references/README.md](references/README.md).

## Gotchas

- **Do not use** root `pnpm run lint` for verification — it runs `biome check --write .` and mutates files the diff did not touch. `check:changed` writes only the changed files.
- **`check:changed` caches last success** in `.temp/check-changed-cache.json`. A later agent in the same checkout skips a check whose inputs have not changed. Biome still writes files whose contents changed. Pass `--no-cache` to run every planned check.
- **Do not use** `git diff HEAD~1` as the sole scope — misses unstaged work and assumes a commit.
- **`check:schemas-imports`** is referenced by webapp `check:types` but the npm script may be missing — see `references/ci-parity.md`.
- **Generators mutate** — `generate:openapi`, translation codegen, and `env --check` can dirty the tree; review diffs after running.
- **CI ≠ complete** — Playwright E2E, mobile sync lint, extension pattern checks, and `@bondery/helpers` unit tests are not in `verify.yml`.
- **Bridge schema drift** is `pnpm run check:bridge-schemas`. Tray PNG drift is `pnpm run check:bridge-tray-icons`. `check:changed` also runs the Bridge Rust checks when `apps/bridge/src-tauri` changes: `cargo fmt --check`, `cargo test -p bridge-core`, and `cargo clippy --workspace --all-targets --all-features -- -D warnings`. When WebKitGTK is missing, clippy runs on `bridge-core` only. Silence a lint with `#[expect(clippy::name, reason = "...")]` on the smallest item. Thresholds live in `apps/bridge/src-tauri/clippy.toml`.

## Verification loop checklist (before handoff)

- [ ] Success criteria written; each item has a verify command or manual check
- [ ] Changed files mapped to workspaces and risk tier recorded
- [ ] `pnpm run check:changed` passed (Biome `--write` on changed files; or full `biome ci .` for PR parity)
- [ ] `check:types` passed for every touched workspace (and consumers when shared packages changed)
- [ ] Boundary gates run for change type (OpenAPI, i18n, contracts, security, migrations, sync, build)
- [ ] Failed commands fixed and re-run until green
- [ ] Skipped checks documented with reason (missing DB, Docker, secrets, scope)
- [ ] Generated-artifact drift reviewed if any generator ran
- [ ] Applicable domain skill checklists completed (api, ux, security, legal, e2e)
- [ ] Report delivered with verdict: `PASS`, `FAIL`, `BLOCKED`, or `PASS_WITH_SKIPS`
