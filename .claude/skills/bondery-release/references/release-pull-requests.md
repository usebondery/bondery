# Release pull requests

A cut changes version numbers, but it ships every pull request since the last cut. The normal template describes one change, so a cut has its own templates. They own the structure. Do not copy their sections here.

| Cut               | Title                                   | Template                                                                                   |
| ----------------- | --------------------------------------- | ------------------------------------------------------------------------------------------ |
| Release candidate | `chore: cut X.Y.Z-rc.N (main outcomes)` | [`release-candidate.md`](../../../../.github/PULL_REQUEST_TEMPLATE/release-candidate.md)   |
| Production        | `chore: cut X.Y.Z`                      | [`production-release.md`](../../../../.github/PULL_REQUEST_TEMPLATE/production-release.md) |

## Write it

```bash
git fetch origin main --tags
node .agents/skills/bondery-release/scripts/release-pr.mjs draft --version X.Y.Z-rc.N > .temp/release.md
```

The script fills in the merged pull requests, the risks it finds in the changed files, and the open beta tests of earlier RCs. Then you write the rest:

1. Rewrite each line under "Users will notice" as an outcome for the user. Move a line to "Self-hosters and operations" when it concerns them.
2. Complete each risk row, or delete it when there is no risk. The script finds files, not meaning. Read the pull request.
3. Turn each "Not tested" note into one test: do this → expect this. Delete a test that beta cannot answer.
4. Delete the comments.

Then `gh pr create --base main --title "chore: cut X.Y.Z-rc.N (...)" --body-file .temp/release.md`.

## What CI checks

The job `quality-rules` runs `release-pr.mjs check` for a title that starts with `chore: cut X.Y.Z`. It fails when:

- a merged pull request is missing from the description. Edit the description, then rerun the job;
- the cut changes more than version numbers (and the changelog, for production). Move the change to its own pull request and merge that first.

## After the merge

Beta runs the RC only after the merge. Do the "Test on beta" list then, tick the boxes in the merged pull request and fill in "Beta result". An agent ticks only what it tested itself. It gives the other tests to the user as a list.

## Open boxes

Production ships all RCs of a version together, so a skipped test still matters. The draft copies open boxes into the next RC.

Before a production cut, read the list of every RC of that version. If a box is open, stop, show it to the user and ask: test it now, or accept it. Write the answer under "Beta result" in the production pull request. No CI check blocks on an open box, so an urgent fix can still ship.
