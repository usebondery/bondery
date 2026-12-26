---
name: bondery-personas
description: >
  Bondery personas: the people who find, run, fix, and use Bondery, with the
  sources they read, what they care about, and when they leave. Use when
  brainstorming a feature, reviewing a design, page, README, doc, or flow from
  a user's point of view, simulating a user, running a persona walkthrough,
  answering "who is the user?" on a card, or adding or updating a persona
  (self-hoster, bug-fixing contributor, AI agent user on a phone, repo visitor).
metadata:
  version: "1.0.0"
  namespace: bondery
---

# Bondery personas

A persona is a lens. It tells you which sources a person opens, what they want first, and what makes them leave. It does not replace your own role. A CTO who reads a persona stays a CTO.

## When to use

- Brainstorm a feature and keep real use in mind
- Review a design, a page, a README, a doc, or an error from the outside
- Walk through a flow as one person and find the step where they leave
- Answer "Who is the user?" in a [`bondery-pm`](../bondery-pm/SKILL.md) sanity check
- Add a persona, or update one after new evidence arrives

## When not to use

- To choose who marketing copy speaks to. [`bondery-brand`](../bondery-brand/references/positioning.md#user-groups) owns the user groups
- To prove that users want something. A persona gives a hypothesis, never evidence
- To check technical correctness. Do that in your own role

## The personas

| Persona                                    | One line                                                             | Read when the work touches                                                        |
| ------------------------------------------ | -------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| [Repo visitor](references/repo-visitor.md) | Found the repository on selfh.st or by chance. Decides in minutes    | README, GitHub page, website hero, docs entry, screenshots, license               |
| [Self-hoster](references/self-hoster.md)   | Installs Bondery on their own VPS, then updates it for years         | `deploy/`, `docs/deploy/`, env variables, migrations, optional features, releases |
| [Bug fixer](references/bug-fixer.md)       | Hit a bug, and wants to fix it with their coding agent and open a PR | `docs/contributing/`, `AGENTS.md`, skills, local setup, checks, CI, issue forms   |
| [Agent user](references/agent-user.md)     | Uses hosted Bondery through an AI assistant, often on a phone        | MCP tools, tool errors, consent screen, `llm-plugins/`, mobile and PWA            |

One human can move between personas. A repo visitor can become a self-hoster, and a self-hoster can become a bug fixer. Use one persona at a time, because each one opens different sources and leaves for different reasons.

## Quick use: keep a persona in mind

1. Pick the persona whose "Read when" column matches the work. Pick two at most.
2. Read the persona file.
3. Check your proposal against **Cares about**, in order, and against **Leaves when**.
4. Name the persona in your output, and say what changed because of it. If nothing changed, say so.

For a full walkthrough of a real page or flow, follow [references/run-a-persona.md](references/run-a-persona.md).

## Non-negotiables

- **Open only what the persona opens.** You know this codebase and they do not. Knowledge from outside their sources makes the result worthless.
- **Let them leave.** Simulated users stay polite and continue. Compare each step with **Leaves when**, and stop at the first match.
- **Write the reaction first, then the score.** A direct request for a number gives an unrealistic answer.
- **Label every claim** as `Observed`, `Reported`, or `Assumed`. See the [labels](references/run-a-persona.md#evidence-labels).
- **Never present persona output as user feedback.** Do not quote it in marketing, in a GitHub reply, or under "How do we know?" on a Plane card.
- **Add evidence, not biography.** No invented name, age, gender, or life story. Extra invented detail adds bias.
- **No personal data.** Link a public issue by number. Do not write the reporter's name.

## Decision tree

| Task                                                | Read                                                       |
| --------------------------------------------------- | ---------------------------------------------------------- |
| Keep a user in mind during design                   | The persona file from the table above                      |
| Walk through a page or flow, or compare two options | [references/run-a-persona.md](references/run-a-persona.md) |
| Add or update a persona                             | [assets/persona-template.md](assets/persona-template.md)   |
| See why the rules exist, with papers                | [references/research.md](references/research.md)           |

Full index: [references/README.md](references/README.md).

## Pre-ship checklist

After a persona run:

- [ ] Only the persona's sources were opened, and the output lists them
- [ ] The output names the first step where the persona leaves, or says why no trigger matched
- [ ] Each finding has an evidence label
- [ ] Reactions came before scores
- [ ] Fixes are written in your own role, after the persona part ends

After a change to a persona file:

- [ ] The file follows [assets/persona-template.md](assets/persona-template.md)
- [ ] **Cares about** is ranked and has five items or fewer
- [ ] **Leaves when** has concrete triggers that a reader can check on a page
- [ ] Each new claim links to its evidence, or sits under **Assumed**
- [ ] No name, invented biography, or private data
- [ ] The table in this file and [references/README.md](references/README.md) list the persona
