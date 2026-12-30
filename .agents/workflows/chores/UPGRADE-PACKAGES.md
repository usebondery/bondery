---
name: Package Upgrade Workflow
description: Safe, incremental process for upgrading pnpm dependencies across the Bondery monorepo.
triggers:
  - monthly dependency maintenance
  - security advisory requiring a bump
  - major framework upgrade (Next.js, Expo, Mantine, etc.)
related:
  - ../../skills/upgrading-expo/SKILL.md
  - ../../skills/next-best-practices/SKILL.md
  - ../../skills/mantine-best-practices/SKILL.md
  - ../../../.github/instructions/changelog.instructions.md
---

# Package Upgrade Workflow

Upgrade dependencies in small steps. One ecosystem per PR. Every touched workspace must **build** before merge.

**Choose a path:**

| Path     | When                               | Go to   |
| -------- | ---------------------------------- | ------- |
| Bulk     | Patch/minor within existing ranges | Step 1  |
| Major    | Range edit or breaking release     | Step 2  |
| Security | Advisory / Dependabot PR           | Step 2S |

**Workspaces:** `apps/api`, `apps/webapp`, `apps/mobile`, `apps/website`, `apps/chrome-extension`, `apps/supabase-db`, and `packages/*`. Package manager: pnpm workspaces + Turborepo.

---

## 0. Baseline

```bash
pnpm outdated -r
pnpm outdated -r --json   # for agents
```

Classify each entry: **patch/minor** → Step 1, **major** → Step 2. Framework minors (Next.js, Expo, Mantine, TypeScript) still go through Steps 2–5.

**React / react-dom** — must be one version across the monorepo. Mixed versions cause duplicate React and broken hooks.

```bash
pnpm ls react react-dom -r
```

Align `react` and `react-dom` to the **same exact version** in every workspace that lists them (`apps/webapp`, `apps/website`, `apps/mobile`, `apps/chrome-extension`, `packages/emails`, etc.). Mobile may use a pin (`19.2.3`) while webapp uses a caret — after any React bump, set them to match.

Also check:

- `pnpm ls <pkg> -r` for duplicate transitive versions (`esbuild`, `zod`, …)
- Expo packages (`~`) — never bulk-update; use Step 2 Expo batch
- `allowBuilds` in `pnpm-workspace.yaml` — add entries for new native/postinstall packages (pnpm replaces npm’s `onlyBuiltDependencies`; run `pnpm approve-builds` locally after adding a dep that needs a build script)
- `patches/` — remove obsolete patches
- Locked agent skills (`skills-lock.json`) — refresh in Step 1 with `npx skills update`; first-party `bondery-*` skills are not in the lock file and must not be overwritten by the CLI
- GitHub Actions tags in `.github/workflows/` and `.github/actions/`
- `.github/workflows/actions.lock` — refresh in Step 1 with `gh actions-lock` or `gh actions-lock --relock`

Save the outdated list for Step 6.

---

## 1. Bulk patch and minor

```bash
pnpm update -r
pnpm install                        # if lockfile looks wrong
```

Skip Expo SDK packages. If a package needs a `package.json` range edit, that is a major upgrade (Step 2). `pnpm update` only moves within declared ranges — use `pnpm --filter <workspace> add <pkg>@<version>` when you need a specific target.

**Locked agent skills** — from repo root, refresh upstream skills listed in `skills-lock.json`:

```bash
npx skills update -y
```

`-y` skips the project/global scope prompt (auto-detects project in this repo). Use `-p` to force project scope. Do not pass `-g`. The command updates skill files under `.agents/skills/{upstream-name}/` and hashes in `skills-lock.json`. Do not hand-edit upstream skill content after the update. First-party `bondery-*` skills are not CLI-updatable.

Review `git diff` of `.agents/skills/` and `skills-lock.json`. If a skill disappeared or was rewritten in a breaking way, record it in Step 6 Deferred (same spirit as deferred packages). A no-op is fine if already current.

**GitHub Actions lockfile** — inventory tags, then refresh from repo root:

```bash
gh actions-lock --relock
```

Review `commit`, `owner_id`, and `repo_id` diffs in `.github/workflows/actions.lock`. Read upstream history before you accept a moved pin. Never edit the lockfile by hand. YAML keeps version tags. Dependabot version PRs stay off (`open-pull-requests-limit: 0`).

Commit skills separately from package bumps when possible:

```text
chore: update agent skills
```

Build every workspace you touched, then commit package bumps:

```text
deps: bump patch and minor dependencies
```

---

## 2. Major upgrades (one ecosystem per PR)

Upgrade shared foundations first, then apps:

1. Root tooling (`turbo`, `@biomejs/biome`)
2. **TypeScript** — all workspaces at once
3. **React / react-dom** — all workspaces at once
4. Shared packages (`packages/schemas`, `packages/helpers`, `packages/mantine-next`, …)
5. `apps/api` → `apps/webapp` → `apps/website` → `apps/chrome-extension` → `apps/mobile`

### Batch together

| Ecosystem             | Workspaces                                             | Notes                                                                                                                                   |
| --------------------- | ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| **TypeScript**        | Every workspace with `typescript` in `devDependencies` | Bump all to the same version. Run `check:types` everywhere, then build all touched workspaces.                                          |
| **React / react-dom** | All apps + `packages/emails`                           | Same exact version everywhere. Run `pnpm ls react -r` after install.                                                                    |
| **Zod**               | `packages/schemas`, `apps/api`, `apps/webapp`          | Run `pnpm --filter @bondery/schemas run check:contracts`.                                                                               |
| **Mantine**           | `apps/webapp`, `apps/website`, `packages/mantine-next` | Same version on every `@mantine/*`. See [mantine-best-practices](../../skills/mantine-best-practices/SKILL.md).                         |
| **Next.js**           | `apps/webapp`, `apps/website`                          | `pnx @next/codemod@latest upgrade`. See [next-best-practices](../../skills/next-best-practices/SKILL.md).                               |
| **Expo SDK**          | `apps/mobile`                                          | `pnpm exec expo install expo@<target>` then `pnpm exec expo install --fix`. See [upgrading-expo](../../skills/upgrading-expo/SKILL.md). |
| **Tamagui**           | `apps/mobile`                                          | All `@tamagui/*` at the same version.                                                                                                   |
| **TanStack Query**    | `apps/webapp`                                          | Query + devtools together.                                                                                                              |
| **TipTap**            | `apps/webapp`                                          | All `@tiptap/*` aligned.                                                                                                                |
| **Supabase**          | `apps/api`, `apps/webapp`, `apps/supabase-db` CLI      | Regenerate types: `pnpm run generate-types`.                                                                                            |
| **Fastify**           | `apps/api`                                             | `fastify` + `@fastify/*` together.                                                                                                      |

Per ecosystem: edit ranges → `pnpm install` → Steps 3–6 → merge before starting the next.

---

## 2S. Security bumps (Dependabot intake)

Dependabot opens security PRs automatically (`.github/dependabot.yml` groups them per ecosystem). **Never merge those PRs directly** — an unverified dependency bump must not reach `main`, because every merge feeds the release-candidate flow. Instead, absorb the bumps into your own verified PR. Dependabot version PRs stay off. Dependabot security PRs still update lockfile entries for onboarded workflows. Absorb those PRs locally.

1. **List the queue:**

   ```bash
   gh pr list --author app/dependabot --state open --json number,title,headRefName
   ```

2. **Apply each bump locally** on your upgrade branch — do not check out or push to Dependabot's branches:

   ```bash
   pnpm --filter <workspace> add <pkg>@<fixed-version>
   # or edit package.json ranges, then: pnpm install
   ```

   Take the target version from the Dependabot PR title/body or `pnpm audit`. For grouped PRs, apply every package in the group. For a GitHub Actions security PR, apply the tag bump in YAML, then run `gh actions-lock`. Review `commit`, `owner_id`, and `repo_id` diffs.

3. **Verify** — Steps 3–5 for the touched workspaces (migration guides for any major bump; a security bump that is itself a major follows the major path instead of being folded in).

4. **One unified PR** — commit all security bumps together as `deps(security): …`, unless a bump is major (then it gets its own PR per Step 2). Include the absorbed Dependabot PR numbers in the PR body.

5. **Close the Dependabot PRs** once your PR is open — comment on each with a link to your PR so the advisory stays tracked until merge:

   ```bash
   gh pr close <n> --comment "Superseded by #<your-pr> — bump applied locally and verified."
   ```

The human merges your PR; that merge is what produces the release candidate. Do not merge, do not cut RCs yourself.

---

## 3. Read migration notes

Before editing code, fetch official release notes and migration guides for each major bump.

```text
Web search: "<package> <from> to <to> migration"
Web search: "<package> <to> breaking changes"
```

Grep the repo for APIs the guide says were removed. List config files that may need updates (`next.config.ts`, `app.json`, `metro.config.js`). Run codemods before hand-editing.

Repo checks:

| Trigger                                        | Command / file                                                                  |
| ---------------------------------------------- | ------------------------------------------------------------------------------- |
| API schema change                              | `pnpm run generate:openapi`                                                     |
| Supabase client bump                           | `pnpm run generate-types` (needs `pnpm --filter apps/supabase-db run start`)    |
| Env renames                                    | `.env.*.example` per app                                                        |
| Extension API break                            | `pnpm run sync-version` rewrites `MIN_EXTENSION_VERSION` (do not hand-edit)     |
| `@better-auth/passkey` or any vendored catalog | Run every script in `scripts/updater/` (`pnpm run update:aaguid-catalog` today) |

---

## 4. Apply code changes

1. Run codemods (`pnx @next/codemod@latest upgrade`, etc.)
2. Fix type errors: `pnpm --filter <workspace> run check:types`
3. Lint: `pnpm run lint` (from repo root; Biome format with write)
4. Regenerate artifacts if needed (OpenAPI, Supabase types)
5. Update `packages/translations` (`src/locales/{en,cs,de}/**`) when UI copy changes
6. Run every script in `scripts/updater/` (snapshot/catalog refreshers). Today that is `pnpm run update:aaguid-catalog` — required after `@better-auth/passkey`, and whenever the community AAGUID list should be refreshed. Review the JSON diff; do not commit an empty `{}` wipe (see `docs/adr/0006-passkeys.mdx`).

One ecosystem per commit:

```text
deps(webapp): upgrade Next.js 16.x → 17.x
```

---

## 5. Build every touched workspace

**Build is the gate.** Type-check and lint alone are not enough — production errors often appear only at build time.

Build each workspace you changed. If a shared package changed, also build its consumers.

```bash
# Apps (from repo root — prefer Turbo; matches CI/Vercel)
pnpm exec turbo build --filter=api
pnpm exec turbo build --filter=webapp
pnpm exec turbo build --filter=website
pnpm exec turbo build --filter=chrome-extension

# Or shortcuts: pnpm run build:api, build:webapp, build:website

# Packages — compiled workspace libraries (required before app builds)
pnpm exec turbo build --filter=./packages/*
# Or per package: pnpm --filter @bondery/schemas run build

# Mobile — no build script; use:
pnpm --filter mobile run check:types
pnpm exec expo-doctor                        # run inside apps/mobile

# Large PR — full check before merge
pnpm run build                          # turbo build (all apps)
```

| Workspace               | Build command                                                                              | Requires                                      |
| ----------------------- | ------------------------------------------------------------------------------------------ | --------------------------------------------- |
| `apps/api`              | `pnpm exec turbo build --filter=api`                                                       | `apps/api/.env.production.local`              |
| `apps/webapp`           | `pnpm exec turbo build --filter=webapp`                                                    | `.env.production.local`, runs icon generation |
| `apps/website`          | `pnpm exec turbo build --filter=website`                                                   | `.env.production.local`                       |
| `apps/chrome-extension` | `pnpm exec turbo build --filter=chrome-extension`                                          | extension env files                           |
| `apps/mobile`           | `check:types` + `expo-doctor`                                                              | —                                             |
| `packages/*`            | `pnpm exec turbo build --filter=./packages/*` or `pnpm --filter @bondery/<name> run build` | —                                             |

**Webapp note:** `check:types` also runs `check:api-fetch -w webapp` — run it even when build passes.

**On failure:** read the error, build dependencies first (turbo graph), fix the break — do not pin old versions without documenting why.

---

## 6. Summarize and propose manual testing

End with a summary in the PR or handoff. Commit `pnpm-lock.yaml` with every `package.json` change.

### 6a. Summary template

```markdown
## Package upgrade summary

### Updated packages

| Package | From | To  | Workspace(s) |
| ------- | ---- | --- | ------------ |

### Breaking changes

| Package | Change | Fix applied |
| ------- | ------ | ----------- |

### Code changes

- apps/webapp: …
- Generated artifacts: openapi / supabase.types (yes/no)

### Build verification

| Workspace | `pnpm run build` | Result |
| --------- | ---------------- | ------ |

### Agent skills

- `npx skills update`: updated / no-op / deferred (reason)
- Breaking skill diffs (disappeared or rewritten): …

### Deferred

| Package / skill | Reason |
| --------------- | ------ |
```

Changelog: **📦 Dependencies** section, `deps:` commit prefix ([changelog instructions](../../../.github/instructions/changelog.instructions.md)).

### 6b. Propose manual and UX testing

Build passing does not mean UX is fine. From the **git diff**, list every changed component, page, hook, and route. Map each to a user-facing flow and propose what a human should click through.

**How to build the test list:**

1. `git diff --name-only` on the upgrade branch
2. Group files by app and feature area
3. For each group, write: **screen → action → what to look for**

**Example output (include this in the PR summary):**

```markdown
### Manual / UX testing

| Area      | Screen / flow                  | What to verify                              |
| --------- | ------------------------------ | ------------------------------------------- |
| Contacts  | People list, person detail     | Table sort, row selection, avatar initials  |
| Chat      | Session sidebar, message input | Streaming, person chips, quota badge        |
| Modals    | Add contact, delete contact    | Open/close, focus trap, confirm destructive |
| Mobile    | Contact detail sheet           | Sheet animation, form save, keyboard        |
| Extension | LinkedIn import popup          | Content script injects, OAuth still works   |
```

**Ecosystem → typical areas to test:**

| If you upgraded…                  | Test these areas                                                    |
| --------------------------------- | ------------------------------------------------------------------- |
| Mantine / `@bondery/mantine-next` | Modals, forms, tables, date pickers, notifications, spotlight       |
| Next.js                           | Page navigation, loading states, server/client boundaries, metadata |
| TanStack Query                    | List pages, optimistic updates, error toasts, refetch on focus      |
| TipTap                            | Rich text fields (notes, interactions)                              |
| Expo / Tamagui / RN               | Navigation, sheets, image picker, secure store, tab bar             |
| Supabase client                   | Auth session, realtime if used, storage uploads                     |
| Fastify / Zod / schemas           | API routes touched by migration; extension + mobile API calls       |
| React / TypeScript                | Any screen using hooks, context, or refs — spot-check main flows    |
| Chrome extension                  | Content scripts, side panel, API version handshake                  |

Mark each row **tested / not tested** in the PR. UI-facing upgrades should not merge with untested rows.

---

## Do not

- Upgrade multiple ecosystems in one PR
- Skip the Step 0 baseline
- Leave `react` / `react-dom` on different versions across workspaces
- Merge without building every touched workspace
- Merge Dependabot PRs directly — absorb bumps locally per Step 2S
- Open Dependabot version PRs — keep `open-pull-requests-limit: 0`
- Edit `.github/workflows/actions.lock` by hand
- Skip manual testing on UI-facing changes
- Commit `package.json` without `pnpm-lock.yaml`
- Hand-edit upstream CLI skill files after `npx skills update`
- Treat first-party `bondery-*` skills as CLI-updatable
