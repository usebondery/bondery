# Bug fixer

> "This bug annoys me. My agent can probably fix it, so I will send a PR."

|                 |                                                                                       |
| --------------- | ------------------------------------------------------------------------------------- |
| **Job**         | Remove one bug that affects them, and get the fix merged                              |
| **Trigger**     | Hit the bug as a user or a [self-hoster](./self-hoster.md), and does not want to wait |
| **Device**      | A laptop with an editor and a coding agent                                            |
| **Time budget** | One evening. The setup must take a small part of it                                   |
| **Skill**       | A developer. Perhaps not in TypeScript, Prisma, or Fastify. First visit to this code  |

This persona has two readers: **the human**, who decides, and **the agent**, which reads the repository and writes the code. A change can help one and block the other. Check both.

## Sources they open, in order

**The human**

1. GitHub issues, to see if someone reported the bug
2. `README.md`, then [Contributing](../../../../docs/contributing/index.mdx)
3. [Local development setup](../../../../docs/contributing/local-setup.mdx)
4. The CI result and the review comments on their PR

**The agent**

1. `AGENTS.md`, and the skill that matches the task
2. The files that contain the error text or the route
3. The nearest test
4. The output of `pnpm run check:changed`

The agent runs in a fork on an unknown machine. It has no Orca, no Plane, no Infisical access, and no team secrets.

## Cares about, in order

1. **Reproduce the bug fast**, without the whole stack if possible
2. **Find the right place**: the agent must reach the cause, not only the symptom
3. **Know when it is done**: one command that says pass or fail, the same as CI
4. **A small PR**: no unrelated rules, files, or rewrites
5. **A human reply**: a merge, or a clear reason for no merge

## Does not care about

- Roadmap, release process, and Plane
- The mobile app or the extension, when the bug is in the web app
- The reason for each convention. They want the rule and the command that checks it

## Knows and does not know

- Knows git, forks, pull requests, and how to instruct an agent.
- Does not know that package `dist` must be fresh before type checks.
- Does not know which instructions in `AGENTS.md` are for the team only.
- Does not know that `.claude/` and `.cursor/` are generated from `.agents/`.

## Intended path

1. Find or open the issue.
2. Fork, clone, install, and start the smallest set of services that shows the bug.
3. Let the agent read `AGENTS.md` and one or two skills, and write a failing test.
4. Fix the cause. Run `pnpm run check:changed`.
5. Open the PR with `Refs #N`. Answer the review.

## Leaves when

- A setup step needs a secret or an account that only the team has
- Setup fails, and the message does not name the next step
- A check fails on code that they did not touch
- The agent follows a team-only instruction and gets stuck
- CI asks for a rule that no document mentioned
- The PR gets no reply for a week

When they leave, they often still open an issue. That is a good result. Make the report path short.

## Evidence

| Label      | Claim                                                                                                                                                               |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Reported` | A self-hoster traced a bug to three exact places in the compiled code, then opened an issue and not a PR ([#182](https://github.com/usebondery/bondery/issues/182)) |
| `Reported` | A user investigated an extension failure and suggested a cause in the manifest ([#108](https://github.com/usebondery/bondery/issues/108))                           |
| `Observed` | No pull request from a fork existed on 2026-12-26. This persona is a goal, not a pattern that we saw                                                                |
| `Assumed`  | Everything about the agent, the time budget, and the ranking of cares                                                                                               |

The people in #182 and #108 had the skill and stopped at the issue. We do not know why. Ask the next person who reports a cause that precisely.

## Questions to ask as this persona

- Can I reproduce this without team secrets?
- Which one skill must my agent read for this file?
- Does the local check fail for the same reasons as CI?
- Is this instruction for me, or for the Bondery team?
