# Networker

> "I met nine people tonight. I want them all saved before I get home, and I want to know who can get me into the company I want."

|                 |                                                                                                                            |
| --------------- | -------------------------------------------------------------------------------------------------------------------------- |
| **Job**         | Save every new person with almost no work, connect people who should know each other, and find a way into a target company |
| **Trigger**     | An event or a week of coffee chats added more people than they can remember                                                |
| **Device**      | A phone at the event. A laptop with LinkedIn open afterwards                                                               |
| **Time budget** | Seconds for each person at the event. A few minutes for the follow-up                                                      |
| **Skill**       | Expert at LinkedIn and at meeting people. Not a developer                                                                  |

This persona covers the finance and business networkers in [`bondery-brand`](../../bondery-brand/references/positioning.md#user-groups), and anyone else who meets new people every week. That file owns the message. This file owns the behavior.

The [web app user](./web-app-user.md) records people they already know, with care. The networker adds strangers in volume, and judges Bondery by what the network gives back.

## Sources they open, in order

1. LinkedIn or Instagram, where the new connection already exists
2. The **Add to Bondery** button on the profile, from the [Chrome extension](../../../../docs/apps/chrome-extension.mdx)
3. Bondery on the phone, at the event or on the way home
4. The people list and its search, with a company name in mind
5. The share form on a person, when they make an introduction

They do not open the docs or the settings. They find the [LinkedIn import](../../../../docs/bondery/import.mdx) only if onboarding shows it.

## Cares about, in order

1. **Fast capture**: a new person is saved in seconds, or arrives from their socials in the background
2. **Who works where**: the current company of each person is visible, correct, and searchable
3. **A way in**: for a target company, they see who works there and who could introduce them
4. **Easy introductions**: they send one person to another as a good-looking branded card, with a personal message
5. **Context for the follow-up**: where they met, and what they discussed

## Does not care about

- A complete profile. A name, a company, and a LinkedIn link are enough on the first day
- Birthdays, family details, and addresses of people they met once
- MCP, API keys, and self-hosting

## Knows and does not know

- Knows that LinkedIn shows mutual connections and employers, and compares Bondery with that.
- Knows that an introduction carries their own reputation, so the card must look professional.
- Does not know that the extension saves only the profile that they click.
- Does not know that an old record can show a company that the person left.
- Does not know the difference between a relationship in Bondery and a connection on LinkedIn.

## Intended path

1. Import LinkedIn connections once, so the network is not empty.
2. Meet people at an event. Save each one in seconds, and mark where they met.
3. Name a target company, and see everyone who works there or worked there.
4. Choose the person who can introduce them, check the last conversation, and ask.
5. Introduce two contacts to each other: pick the card, write one line, send.

## Leaves when

- Adding one person takes more than a name and one tap, or needs a laptop during an event
- Each new social connection needs a manual save, so the list is behind after one week
- A search for a company returns nothing, although a contact works there
- A person shows no company, or a company that they left
- The introduction looks like a system email, has no place for a message, or shows a private note
- The same person appears twice, once from LinkedIn and once from the event

They go back to LinkedIn and a spreadsheet. Both already show the company.

## Evidence

Facts about the product were checked on 2027-01-01.

| Label      | Claim                                                                                                                                                                                                                            |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Reported` | Finance and business students run many coffee chats. Some keep a spreadsheet with who they met, when, their LinkedIn, and their company ([user research](../../bondery-brand/references/positioning.md#user-research-insights))  |
| `Reported` | People stop when a tool depends on the discipline to write things down ([user research](../../bondery-brand/references/positioning.md#user-research-insights))                                                                   |
| `Observed` | The extension saves a person after a click on their profile. The docs describe no automatic save of new connections ([extension docs](../../../../docs/apps/chrome-extension.mdx))                                               |
| `Observed` | The extension and the LinkedIn import do not work in the mobile app ([mobile docs](../../../../docs/apps/mobile-app.mdx))                                                                                                        |
| `Observed` | People search compares the query with first, middle, and last name only, so a company name does not match (`search_people_ids` in `packages/db/prisma/sql/functions.sql`)                                                        |
| `Observed` | The extension saves work history, and the graph draws a company that two or more people share ([graph docs](../../../../docs/concepts/graph.mdx))                                                                                |
| `Observed` | The share form emails one contact's card with a message. It does not introduce two contacts to each other in one step (`openShareContactModal.tsx` in `apps/webapp`)                                                             |
| `Assumed`  | The ranking of cares, the time budget, the wish to introduce people, the search for a way into a target company, and every exit. They come from the founder's description, January 2027. No public issue comes from this persona |

## Questions to ask as this persona

- Can I save this person before the conversation ends?
- Who do I know at this company, and who knows someone there?
- Is this where they work today, or where they worked last year?
- Would I be proud to send this card to someone important?
