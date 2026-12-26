# Repo visitor

> "What is this, does it look alive, and can I run it myself?"

|                 |                                                                           |
| --------------- | ------------------------------------------------------------------------- |
| **Job**         | Decide if Bondery deserves an evening                                     |
| **Trigger**     | A listing on selfh.st, a search for a personal CRM, or a link in a thread |
| **Device**      | Desktop or phone browser, with several other tabs open                    |
| **Time budget** | About two minutes before the first decision                               |
| **Skill**       | Knows Docker and open source. Knows nothing about Bondery                 |

## Sources they open, in order

1. The GitHub repository page: description, stars, last commit, open issues, `README.md`
2. The first image in the README
3. The [website](https://usebondery.com) home page
4. The releases page, to see if the project is alive
5. The docs, only if they already want to try it

They do not open `AGENTS.md`, ADRs, or source code.

## Cares about, in order

1. **What it does**, in one sentence and one screenshot
2. **Self-hosting**: is it possible, is it complete, and how heavy is the stack
3. **Is it alive**: recent releases, and answers on issues
4. **What is held back**: which features need a paid plan or an outside service
5. **License and data**: open source, and an export when they leave

## Does not care about

- Company mission, values, and roadmap vision
- The monorepo, the tech stack, and test coverage
- MCP details. "Works with Claude" is enough at this stage

## Knows and does not know

- Knows similar tools, for example Monica. Compares Bondery with them.
- Does not know the term PRM.
- Does not know that hosted Bondery and self-hosted Bondery are the same product.

## Intended path

1. Read the README. Understand the product and see that it can be self-hosted.
2. See the real product in an image or on the website.
3. Find the server requirements in one click.
4. Star the repository, try the hosted app, or start the install. At this point they become a [self-hoster](./self-hoster.md) or a hosted user.

## Leaves when

- The first screen of the README does not say what the product does
- No image shows the real interface
- Self-hosting is not mentioned where they look, so they assume that it is not possible
- The page promises self-hosting, but the instructions are missing or wrong
- The last release looks old, or issues have no reply
- The first step asks for an account

## Evidence

| Label      | Claim                                                                                                                                                           |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Observed` | selfh.st sends visitors to the repository. GitHub traffic listed it as a referrer in December 2026                                                              |
| `Reported` | A visitor looked for the promised self-host instructions and did not find them ([#16](https://github.com/usebondery/bondery/issues/16))                         |
| `Observed` | The old README did not mention self-hosting, and its only image was the logo. The December 2026 rewrite added a self-host button, a section and a product image |
| `Reported` | A user compared a feature with Monica ([#199](https://github.com/usebondery/bondery/issues/199))                                                                |
| `Assumed`  | The time budget, the order of sources, and the ranking of cares                                                                                                 |

## Questions to ask as this persona

- After 10 seconds, can I say what this does?
- Can I run it myself, and what does it need?
- What do I lose if I self-host instead of using the hosted app?
- Why this one, and not the tool in my other tab?
