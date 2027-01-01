<!-- BEGIN:turborepo-agent-rules -->

# This is NOT the Turborepo you know

Turborepo configuration, task behavior, and CLI commands can vary between installed versions and may differ from your training data. Resolve the `turbo` package from this file's directory or relevant workspace; in monorepos, it may not be visible from the repository root. For example, run `node -p "require.resolve('turbo/package.json')"` from a workspace that depends on `turbo`.

Read `docs/README.md` inside that installed package first, then read the relevant pages from its `docs/` directory before changing Turborepo configuration or commands. Heed deprecation notices. These bundled docs match the installed package version and are available without network access.

This block is written and re-added by `turbo` before repository-scoped commands when an AI agent is detected. In the Turborepo source repository, its template is defined in `crates/turborepo-cli/src/cli/agent_guidance.rs`. Removing the managed block while updates are enabled means a later qualifying invocation will add it again. Set `"agentGuidance": false` in the root `turbo.json` or `turbo.jsonc` to opt out; this does not remove an existing block. Keep the block committed with your work to avoid an uncommitted change on the next agent invocation.
<!-- END:turborepo-agent-rules -->

## Scratch files

Put scratch files in `.temp/` (gitignored): logs, throwaway scripts, dumps. Never commit them, and never leave them at the repo root.

## Root causes, not stopgaps

Fix the root cause. Do not ship a stopgap and mention it in the report. Reproduce a failure in isolation, change one variable at a time, and verify through the real path (the supervisor or turbo, not a manual run).

`scripts/check/check-no-workarounds.mjs` enforces this: pre-commit, commit-msg and CI reject "workaround", "hack", "kludge", "band-aid", "for now" and "temporary fix" in added code and commit messages. If a stopgap is truly unavoidable, open an issue and mark the line `allow-workaround(#<issue>)`. The issue owns removing it.

## The loop: write, check, fix, report

After every change, run `pnpm run check:changed` before you report. It runs only the checks your diff can break (Biome, stopgap wording, types for affected packages, docs, i18n, OpenAPI, API errors, env) in parallel, in well under a minute when cached. Biome applies safe fixes on the changed files (`--write`); it does not run `biome check --write .`. Fix failures at the cause, re-run, and report only when it passes. Claude Code and Cursor Stop hooks enforce this. CI runs the full `pnpm run check`.

Package `dist` must be fresh. Types and Node generator scripts read compiled `dist`, so after you change `packages/*` (or switch branch) run `pnpm run build:packages` before any manual generator or type check. `check:changed` does this itself, first.

Prefer a Biome rule for any code-structure rule (native rules first, GritQL plugins for custom patterns). Prefer GritQL where one file decides the rule. Use a script only for what Biome cannot do: comment wording, rules scoped to the diff, commit messages and cross-file consistency.

## Screenshots: use `pnpm run shots`

Take screenshots of the webapp with `pnpm run shots -- people settings/connections --theme light,dark`. It signs in as a sample account, captures each page at phone and desktop size, reports page errors and overflow, and prints the line that shows the shots in an Orca chat. Do not write a one-off Playwright script. All options: `.agents/skills/bondery-e2e-tests/references/page-shots.md`.

## Wireframes: use `pnpm run wireframe`

Show a UI proposal as a board: all screens of a flow on one page, in the chat. Write it as `design/flows/<name>.mjs` with the shared pieces and run `pnpm run wireframe -- <name>`. It checks for cut-off content, covered forms and wrong theme colors, and prints the line for the chat. Do not write a one-off HTML mockup. Read `.agents/skills/bondery-wireframes/SKILL.md` first.

## Browser support: check, do not guess

Never answer a browser-support question from memory. Run `pnpm exec caniuse <feature>` (`@bramus/caniuse-cli`, a root dev dependency) and read its table. Run `pnpm exec caniuse --update` when it reports old data. Use modern web APIs directly, with no fallback for a browser the table shows as unsupported by the browsers we target.

## Commits: commit means push

When the user asks you to commit, commit and push the branch in the same step. Never push `main` or `master` without asking first. Report a failed push; do not retry it silently.

## Pull requests: use the skill

Before you open or edit a pull request, read `.agents/skills/bondery-pull-requests/SKILL.md` and complete `.github/PULL_REQUEST_TEMPLATE.md`. `gh pr create` does not apply the template to a body you pass. The title is `type(scope): outcome` with a changelog type, for example `fix(webapp): stop crash when checkout has no user`.

## Translations: use DeepL

Translate UI strings with the DeepL API, never from memory: `pnpm run i18n:translate -- --file <catalog file> --keys <a.b,c.d>`. Pull the key once with `pnpm run env:pull:dev` (it lands in the gitignored `.agents/tools/deepl.env.local`). Send English catalog strings only, never user data. When the DeepL quota is used up (456), translate with the cheapest model of your subscription (Claude: a Haiku subagent) and write the result with `--apply <json>`, which runs the same checks. Read `.agents/skills/bondery-i18n/references/deepl.md` first: DeepL cannot set the form of address for 18 locales, and the tool leaves those for you to translate by hand.

## Agent files: one source

Edit agent definitions in `.agents/agents/`, skills in `.agents/skills/`, team MCP servers in `.agents/mcp/mcp.json`, and agent hook config in `.agents/hooks/hooks.json`. Never edit `.claude/agents/`, `.claude/skills/`, `.claude/settings.json`, `.cursor/agents/`, `.cursor/hooks.json`, `.mcp.json`, or `.cursor/mcp.json`: they are generated mirrors so Claude Code (including inside Orca) and Cursor see the same files. Pre-commit runs `pnpm run agents:sync` and stages the mirrors; `check:agent-files` fails on drift in `check:changed` and CI. `agents:sync` also sets `attributeCommitsToAgent` and `attributePRsToAgent` to false in `~/.cursor/cli-config.json` when that file exists. Plane MCP is the `plane-so` server in Orca's MCP settings, not a repo server. Claude Code and Cursor Stop hooks both run `scripts/check/agent-stop-hook.mjs` (`check:changed`). Claude-only SessionStart and UserPromptSubmit hooks stay under `claude` in `.agents/hooks/hooks.json` and still call scripts in `scripts/` (see `scripts/dev/claude-prompt-hook.mjs`).

## Working alongside other agents (Orca)

- At start and before editing shared code, run `orca worktree ps --json` to see who is doing what.
- Keep your status short and current when you start, get blocked and finish: `orca worktree set --worktree active --comment "..."`
- Stay within your feature. Ask before editing another agent's area.
- Before changing a shared API, types, schema or dependencies, message affected agents: find their handle with `orca terminal list --json`, then use `orca orchestration send`.
- Answer questions from other agents with `orca orchestration reply`.
- Don't wait for a reply unless you can't continue safely.
- Never type into another agent's terminal.
- For exact command syntax, use the `orca-cli` skill.
