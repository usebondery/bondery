<!--
Title: chore: cut X.Y.Z-rc.N (two or three main outcomes)
Fill this file with: node .agents/skills/bondery-release/scripts/release-pr.mjs draft --version X.Y.Z-rc.N
A cut contains version numbers only. A fix gets its own pull request first.
Delete every comment and every section that does not apply. Keep "Test on beta" and "Beta result".
-->

## Summary

<!-- 1 to 3 sentences: why cut now, and the most important change. -->

- Compare: <!-- https://github.com/usebondery/bondery/compare/vPREVIOUS...main -->
- Rollback: <!-- the previous RC, or "not possible" and why -->

## What is in this cut

<!-- Every pull request merged since the previous version tag, each one once: outcome in plain words (#N). CI checks the numbers. -->

### Users will notice

### Self-hosters and operations

### Security

### Dependencies

### Internal

## Risks and one-way steps

<!-- One row for each risk. Name every step that deletes data or cannot be undone. -->

| Area | What happens | Can it be undone? | Do this first |
| ---- | ------------ | ----------------- | ------------- |

## Test on beta

<!-- Tick a box after the merge, when beta runs this version. A box that stays open moves to the next RC. -->

### Always

- [ ] The api and webapp containers show this version
- [ ] `https://api.beta.usebondery.com/health/ready` answers `"status":"ok"`
- [ ] Log in with an email link and with GitHub
- [ ] Create, edit and delete a contact that has a photo
- [ ] The change reaches the mobile app
- [ ] The staging extension from the GitHub prerelease saves a person

### For this cut

<!-- One line for each risky change: "#N: do this → expect this". Start from the "Not tested" line of each pull request. -->

### Still open from earlier RCs

<!-- Every open box of the earlier RCs of this version. Production ships all of them together. -->

## Beta result

<!-- Fill in after the test: who, when, and "passed" or the problems with their pull requests. No personal data. -->

Not tested yet.

## Checks before the merge

- [ ] Only version numbers changed
- [ ] `pnpm check` and `pnpm run check:versions` pass, or the exception is named here
- [ ] I read the full list above, and each risk has a row and a beta test
