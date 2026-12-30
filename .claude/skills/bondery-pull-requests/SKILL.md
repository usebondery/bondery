---
name: bondery-pull-requests
description: >
  How to open and update a Bondery pull request: the title format
  type(scope): outcome with the changelog types, the body structure from
  .github/PULL_REQUEST_TEMPLATE.md, and the commit message that lands on main.
  Use when opening a PR, running gh pr create or gh pr edit, writing or reviewing
  a PR title, description or body, naming a squash commit, or preparing a branch
  for review.
metadata:
  version: "1.1.0"
  namespace: bondery
---

# Bondery Pull Requests

A reviewer must understand the problem, the change and the risk before they open the diff.

## When to use

- Open a pull request, or change the title or body of one
- Write the commit message of a branch with one commit
- Review a pull request title or description

## When not to use

- Decide which checks to run. Use [`bondery-verification-loop`](../bondery-verification-loop/SKILL.md)
- Write the changelog entry. Use [`bondery-changelog`](../bondery-changelog/SKILL.md)
- Reply to the reporter of an issue. Use [`bondery-github-issues`](../bondery-github-issues/SKILL.md)

## Non-negotiables

1. **Use the template.** [`.github/PULL_REQUEST_TEMPLATE.md`](../../../.github/PULL_REQUEST_TEMPLATE.md) owns the body structure. Read it each time. Do not copy its sections into another file. A release cut (`chore: cut X.Y.Z`) uses its own template: see [`bondery-release` release-pull-requests.md](../bondery-release/references/release-pull-requests.md).
2. **Use a changelog type in the title.** The table in [`bondery-changelog` format.md](../bondery-changelog/references/format.md#categories-and-commit-prefixes) owns the types.
3. **State the problem in words.** A link to an issue or an alert is not a description.
4. **Report only the tests that ran.** Put everything else under "Not tested".
5. **Do not write `Fixes`, `Closes` or `Resolves` before an issue number.** In the title, the body or a commit, these words close the issue on merge. See [pipeline.md](../bondery-github-issues/references/pipeline.md) for `Refs #N`.
6. **One pull request has one purpose.** If the title needs "and", consider two pull requests.
7. **No secrets and no personal data.** The repository is public. This covers screenshots and logs. Do not describe how to exploit a vulnerability that is still live in production.
8. **Do not merge without a request from the user.**

## Title

`type(scope): action and outcome`

| Part    | Rule                                                                                                                                                                                          |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`  | The type of the main change. It matches the changelog section of the entry. Use `chore` only when the change needs no entry                                                                   |
| `scope` | The app or package folder: `webapp`, `api`, `mobile`, `website`, `chrome-extension`, `schemas`. An area such as `deploy` or `auth` is also correct. Omit it when several areas change equally |
| Outcome | Start with a verb in the imperative. Name the thing that changes for the user or the operator. No full stop                                                                                   |
| Length  | About 50 characters. The maximum is 65, because GitHub adds ` (#123)` and cuts a commit subject after 72                                                                                      |

| Bad                              | Good                                                |
| -------------------------------- | --------------------------------------------------- |
| `Fix bug`                        | `fix(webapp): stop crash when checkout has no user` |
| `Update files`                   | `refactor(api): share one contact length limit`     |
| `feat: new stuff for contacts`   | `feat(webapp): filter people by tag`                |
| `fix(ci): repair the smoke test` | `ci: wait for the API in the smoke test`            |

## Body

The comments in the template say what each section needs. These rules decide how much to write:

- **Length follows risk.** A one-line fix can have one sentence per section. A migration needs more.
- **Remove the sections "How / Key decisions" and "Screenshots / Output" when they are empty.** Keep all other sections.
- **"Why" is never "to fix the bug".** Name the result: fewer failed imports, a safer release, less support work.
- **Follow the [ASD-100](../bondery-writing/references/asd-100.md) register.** Short sentences, active voice, no marketing words.
- **Do not add a line that says an agent wrote the pull request.**

GitHub enforces an up-to-date branch and green checks, so the checklist does not repeat them.

## Workflow

1. Read the full diff: `git fetch origin && git diff origin/main...HEAD`. Describe the diff, not the plan.
2. Copy the template to `.temp/pr.md` and complete it. `gh pr create --body` and `--body-file` ignore the template.
3. Check the title again before the merge. The squash commit on `main` always uses the **pull request title** (`squash_merge_commit_title` in [`repo-settings.json`](../../../.github/repo-settings.json)). CI does not check the format, so a bad title lands on `main`.
4. Add `Refs #N` to a commit message when the change fully resolves an issue. The squash keeps commit messages and drops the body.
5. Run `gh pr create --base main --title "..." --body-file .temp/pr.md`.
6. Update the title and the body when the branch changes. An old description is worse than a short one.
7. Read the CI result. Fix a failure before you report that the pull request is ready.

## Pull request checklist (before you share the link)

- [ ] Title is `type(scope): outcome`, uses a changelog type, and has 65 characters or fewer
- [ ] "Context / Issue" states the root problem in words, not only a link
- [ ] "Why" names an engineering goal and a user or business goal
- [ ] Migrations, new environment variables, breaking changes and deploy order are named, or there are none
- [ ] "Testing" separates what ran from what did not
- [ ] No template comment, empty section or closing keyword remains
- [ ] Each ticked checkbox is true
- [ ] No secret, personal data or attribution line
