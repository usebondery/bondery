# Issue pipeline

State machine for GitHub issues from first report through production ship. Pair with [comments.md](comments.md) for letter text.

## States

| State                     | Actions                                                                 | Plane MAIN                                     | GitHub              |
| ------------------------- | ----------------------------------------------------------------------- | ---------------------------------------------- | ------------------- |
| **Needs info**            | Ask **one** question. Add label `❓ needs info`.                        | No card                                        | Stay open           |
| **Needs info → answered** | Remove `❓ needs info`. Triage again.                                   | Per new triage                                 | Stay open           |
| **Duplicate**             | Add label `🔁 duplicate`. Comment with link to the open issue.          | No card                                        | Close `not_planned` |
| **Decline**               | Honest no in comment.                                                   | No card                                        | Close `not_planned` |
| **Already shipped**       | Production-style comment (version live).                                | No new card unless one already exists          | Close `completed`   |
| **Accepted**              | Ack comment. Create MAIN card.                                          | Inbox, Source Users, issue URL in description  | Stay open           |
| **Pull request merged**   | Comment the PR URL. Work may still be in RC or unreleased.              | Card progresses per PM workflow                | Stay open           |
| **RC**                    | Comment names `vX.Y.Z-rc.N`. Beta channel only.                         | Card may be in Release queue                   | Stay open           |
| **Production**            | Comment names production version, changelog, update doc when self-host. | Release queue → Released (see release handoff) | Close `completed`   |

Do not close accepted work at merge. Close at production when the fix is live on hosted Bondery, or tell self-hosters the version to run.

## Form "Where" → Plane Surface

Map the dropdown from `.github/ISSUE_TEMPLATE/bug.yml` and `feature.yml`:

| Form option      | Plane Surface label       |
| ---------------- | ------------------------- |
| Web app          | Surface: Webapp           |
| Mobile           | Surface: Mobile           |
| Chrome extension | Surface: Chrome Extension |
| Website          | Surface: Docs             |
| Not sure         | Surface: All platforms    |
| Self-hosted      | See below                 |

**Self-hosted:** If they report the web app, mobile app, or extension they run themselves, use that product Surface. Say **self-host** in the MAIN outcome title when it matters. Use **Surface: Infra** only when the report is about install, upgrade, or compose, not product behavior inside those apps.

Exactly one Surface label per card. Source label is always **Source: Users** for GitHub issues.

## MAIN card on accept

Create a card only when work is **accepted** (bug or feature we will do).

| Field         | Value                                                                                          |
| ------------- | ---------------------------------------------------------------------------------------------- |
| Project       | MAIN (see [bondery-pm](../../bondery-pm/SKILL.md))                                             |
| State         | Inbox                                                                                          |
| Source label  | Source: Users                                                                                  |
| Surface label | Per table above                                                                                |
| Description   | Include the public GitHub issue URL                                                            |
| Title         | `[Bug]` or `[Feature]` plus an outcome. Leave the GitHub issue title as the reporter wrote it. |

Never put Plane id or Plane URL on GitHub.

Public ROADMAP cards follow [bondery-roadmap](../../bondery-roadmap/SKILL.md) opt-in rules only. A bug does not get a ROADMAP card.

## Pull requests and `Refs #N`

When a pull request fully addresses an issue, the merge commit message must include `Refs #N`.

Do **not** use `Fixes #N`, `Closes #N`, or `Resolves #N`. GitHub closes the issue at merge when those keywords are used.

After merge, comment the PR URL. Keep the issue open until production ship unless **already shipped** applies.

## If GitHub closed the issue at merge

Someone may have used `Fixes` / `Closes` / `Resolves`, or closed manually.

1. Draft a reopen comment. Explain the issue stays open until production version `X.Y.Z` is live.
2. Show exact text. Ask the operator before post or reopen.
3. Reopen only when production is **not** live yet.
4. Do not add a bot or automation to reopen issues.

## RC comments

- Name the tag explicitly: `v1.9.0-rc.1` style (`v` prefix, semver, `-rc.N`).
- Say the issue stays open until production `1.9.0` (or the matching final version) is live.
- RC is for hosted beta validation. Do not tell self-hosters to upgrade to an RC.
- Stay open after the RC comment.

## Production comments

- Thank them for the report.
- Name the production version (for example `1.9.0`).
- Link changelog: `https://usebondery.com/docs/changelog/X.Y.Z` (user-outcome prose only on that page; no issue numbers in changelog).
- Hosted users: say the app is already on that version.
- Self-host: say update to that version and update **api** and **webapp** together. Link `https://usebondery.com/docs/deploy/update`.
- Optional: mention the pull request URL when it helps.
- End with the stage HTML marker (see below).
- Close as `completed`.

Do not invent a ship date. Do not backfill multiple missed RC comments before production. One production comment still carries version, changelog, and PR when relevant.

## Stage marker in comments

Hidden HTML at the end of RC or production comments (script and operators use it to avoid duplicate posts):

```html
<!-- bondery-issue:stage=production;version=1.9.0 -->
```

RC example:

```html
<!-- bondery-issue:stage=rc;version=1.9.0-rc.1 -->
```

Use the real version string in the marker.

## Production ship → Plane MAIN

When the production comment is posted:

1. Move the linked MAIN card **Release queue** → **Released** using the existing release handoff. See [../../bondery-pm/references/release-handoff.md](../../bondery-pm/references/release-handoff.md).
2. Do not invent a Plane state name. Use UUIDs from Plane MCP when updating.
3. Coordinate tag and deploy steps with [bondery-release](../../bondery-release/SKILL.md).

## GitHub labels

The repo keeps **five** labels and no more: the four below plus `dependencies` (Dependabot sets it). Triage state lives in Plane and in the issue state, so a label must earn its place by driving a script or a template. Do not add a label for priority, area, or status.

GitHub seeds every new repo with nine default labels (`bug`, `enhancement`, `duplicate`, `question`, `invalid`, `wontfix`, `documentation`, `good first issue`, `help wanted`). They duplicate ours and stay empty. Delete them (`gh label delete <name> --yes`) if they come back, and keep Dependabot on `dependencies` only through `labels:` in `.github/dependabot.yml`, so it does not add `javascript`.

Record these on the repo when missing:

```bash
gh label create "🐛 bug" --color "d73a4a" --description "A defect in Bondery" --force
gh label create "💡 feature request" --color "fbca04" --description "A capability someone wants" --force
gh label create "❓ needs info" --color "c5def5" --description "Waiting on one answer from the reporter" --force
gh label create "🔁 duplicate" --color "cfd3d7" --description "Same as an open issue" --force
```

Bug and feature templates apply `🐛 bug` and `💡 feature request` on create. Add triage labels by hand when needed.

## Changelog and update docs

| Doc              | URL pattern                                   | Rule                                                              |
| ---------------- | --------------------------------------------- | ----------------------------------------------------------------- |
| Changelog        | `https://usebondery.com/docs/changelog/X.Y.Z` | User-outcome prose. Do not list GitHub issue numbers on the page. |
| Self-host update | `https://usebondery.com/docs/deploy/update`   | Link when the reporter self-hosts or the fix affects deploy       |

Issue comments bridge users to those pages. Changelog authoring stays in [bondery-changelog](../../bondery-changelog/SKILL.md).

## Pipeline checklist

- [ ] State matches table (needs info, duplicate, decline, already shipped, accepted, RC, production)
- [ ] Labels correct; `❓ needs info` removed after answer
- [ ] Close reason `completed` vs `not_planned` matches state
- [ ] Surface and Source labels set on MAIN card when created
- [ ] `Refs #N` on merges; issue still open until production unless already shipped
- [ ] Stage HTML marker on RC and production comments
- [ ] Production posted → MAIN Release queue → Released per release handoff
- [ ] Operator approved exact comment before any GitHub write
