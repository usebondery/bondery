# Design a persona

What we learned when we designed the first five personas. Read this before you add or change one. The studies are in [research.md](./research.md). The file format is in [../assets/persona-template.md](../assets/persona-template.md).

## Decide if you need a new persona

Split two personas when they **open different sources** or **leave for different reasons**. A different job title is not a reason.

Example: the repo visitor and the self-hoster can be the same human. The visitor reads a README for two minutes and leaves when it is unclear. The self-hoster reads logs for an evening and leaves when an error does not name its cause. One file would hide one of them.

## What each part is for

| Part                            | Why it exists                                                                                                  |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| **Sources they open, in order** | It limits what the model can use. A model that knows the codebase explains every gap away                      |
| **Cares about, in order**       | Synthetic users care about everything. Real people care about one or two things. A ranked list forces a choice |
| **Does not care about**         | It stops the team from adding what only the team likes                                                         |
| **Knows and does not know**     | Background brings a simulation closer to human judgment. It also shows which words need an explanation         |
| **Intended path**               | It is our target. It is not a prediction, because agents take a more direct path than people                   |
| **Leaves when**                 | A general permission to leave does not work. A trigger that you can check on a page does                       |
| **Evidence**                    | It separates what we know from what we guess, so that a guess does not become a fact later                     |
| **The quote at the top**        | It gives the voice in one line, without a biography                                                            |

## Rules for the content

1. **Start from real words.** Read issues, support email, and user calls before you write. Write the persona after that, not before.
2. **Use a role as the name.** A human name, an age, or a gender adds stereotypes and no information about Bondery.
3. **Make each trigger checkable.** "The page is confusing" is not a trigger. "The first screen does not say what the product does" is a trigger.
4. **Keep it short.** Each extra line that a model invents can add bias. Remove a line if no decision depends on it.
5. **Link to facts that change.** Link to the docs for features and limits. If you must state one, add the date of the check.
6. **Write down what you do not know.** An honest gap tells the next person what to ask a real user.

## People who work through an agent have two readers

The bug fixer and the agent user both have an AI between them and Bondery. The human and the agent open different sources and fail in different ways. A clear consent screen does not help an assistant that reads a vague tool description. List the sources of both, and check both.

## What the Bondery evidence taught us

State on 2026-12-26:

- **Seven outside issues are the main public evidence.** Four are about daily web app use ([#132](https://github.com/usebondery/bondery/issues/132), [#199](https://github.com/usebondery/bondery/issues/199), [#200](https://github.com/usebondery/bondery/issues/200), [#201](https://github.com/usebondery/bondery/issues/201)). Three of those four come from one person.
- **selfh.st sends visitors to the repository.** This is why the repo visitor starts there.
- **Skilled people stop at the issue.** Two reporters investigated the cause and did not open a PR ([#108](https://github.com/usebondery/bondery/issues/108), [#182](https://github.com/usebondery/bondery/issues/182)). No PR from a fork existed, so the bug fixer is a goal.
- **The agent user is silent.** No public issue comes from this persona. Silence is not satisfaction. This persona needs interviews first.
- **The first look as a repo visitor found a real gap.** The README did not mention self-hosting, and its only image was the logo. The gap was `Observed` in the file. The reaction of a real visitor stays `Assumed`.

## Keep a persona alive

- When a new issue or call matches a persona, add it to **Evidence**.
- When it contradicts a persona, change the persona. Do not explain the person away.
- When a claim moves from `Assumed` to `Reported`, add the link.
- When a fact with a date is older than six months, check it again.

## Checklist

- [ ] The persona opens different sources, or leaves for different reasons, than the others
- [ ] Real words were read before the file was written
- [ ] Every **Leaves when** trigger can be checked on a page or in a log
- [ ] Facts that change are linked or dated
- [ ] If an agent acts for the person, both readers are listed
- [ ] The evidence table admits what is assumed
