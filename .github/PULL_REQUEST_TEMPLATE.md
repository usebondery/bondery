<!--
Title: type(scope): action and outcome, about 50 characters.
  Good: fix(webapp): stop crash when checkout has no user
  Bad:  Update files / Fix bug
Types: feat, fix, refactor, security, docs, style, perf, test, ci, deps, chore.
Delete every comment and every section that does not apply.
-->

## Context / Issue

<!--
State the root problem in 1 to 5 sentences: what happens, who is affected, what causes it. Then add the link. A link alone is not enough.
Write the issue as a plain #N. "Fixes", "Closes" and "Resolves" close it on merge, before the fix is in production.
If this pull request fully resolves the issue, put "Refs #N" in the commit message too.
-->

## What changed

<!-- The change in behavior, one bullet per change. Do not list files: the diff shows them. -->

-

## Why

<!--
The engineering goal, and the user or business goal it serves. Write it also for a one-line change: a new default value can change how the whole app behaves.
-->

## How / Key decisions

<!--
Only what the diff does not make obvious: trade-offs, rejected options, ADRs.
Always name a migration, a new environment variable, a breaking change, a deploy order, or a step that cannot be rolled back.
-->

## Testing

- Automated: <!-- tests added or changed, and the commands you ran with their result -->
- Manual: <!-- the steps you did and what you saw -->
- Not tested: <!-- say what and why, or "nothing known" -->

## Screenshots / Output

<!-- Before and after for a UI change. CLI output or a plan diff for tooling. -->

## Checklist

- [ ] The changelog has an entry in `docs/changelog/unreleased.mdx`, or this change does not need one
- [ ] Docs, environment examples and analytics events match the change, or none is affected
- [ ] I read the full diff, and it has no unrelated change
