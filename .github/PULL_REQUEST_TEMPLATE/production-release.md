<!--
Title: chore: cut X.Y.Z
Fill this file with: node .agents/skills/bondery-release/scripts/release-pr.mjs draft --version X.Y.Z
A cut contains the version numbers and the dated changelog only.
Delete every comment and every section that does not apply.
-->

## Summary

<!-- 1 to 3 sentences: what this release gives to users. -->

- Changelog: <!-- docs/changelog/X.Y.Z.mdx -->
- Containers come from: <!-- vX.Y.Z-rc.N (#N). Production promotes these images and does not build new ones. -->

## Beta result

<!-- Copy the result of the last RC. For each open box: what it is, and that the release owner accepted it. -->

- Result:
- Open boxes:

## Merged after the last RC

<!-- These pull requests are NOT in the containers. If one must ship, cut another RC. CI checks the numbers. -->

## Risks and one-way steps

<!-- Collect the rows of every RC of this version. -->

| Area | What happens | Can it be undone? | Do this first |
| ---- | ------------ | ----------------- | ------------- |

## Rollback

<!-- The previous production version, and what a rollback does not bring back. -->

- Version: <!-- BONDERY_INFRA_VERSION=X.Y.Z -->
- Not restored by a rollback:

## Release steps

<!-- Tick each box after the merge, in this order. The bondery-release skill has the commands. -->

- [ ] The commit is on `release`, then the tag `vX.Y.Z` is pushed
- [ ] The Chrome Web Store shows the new version
- [ ] Backup of the database and the file storage is done, minutes before the approval
- [ ] `production-containers` is approved, and the deploy job is green
- [ ] Production works: log in and save one change
- [ ] The live extension version is recorded with `pnpm run release:record-extension X.Y.Z`

## Checks before the merge

- [ ] Only version numbers and the changelog changed
- [ ] `pnpm check` and `pnpm run check:versions` pass, or the exception is named here
- [ ] Every beta box is ticked, or the release owner accepted the open ones above
