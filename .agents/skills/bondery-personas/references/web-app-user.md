# Web app user

> "I want to write down the people in my life properly, and I want the tool to stay out of my way."

|                 |                                                                               |
| --------------- | ----------------------------------------------------------------------------- |
| **Job**         | Keep a correct record of the people they know, and find it again fast         |
| **Trigger**     | A spreadsheet, phone notes, or another tool became too messy                  |
| **Device**      | The web app in a desktop browser. It can be Firefox or Brave, not only Chrome |
| **Time budget** | One long session to set up. Then a few minutes at a time                      |
| **Skill**       | Comfortable with web apps. Not always a developer                             |

## Sources they open, in order

1. The onboarding, then the screen that they land on
2. The labels, icons, and tooltips on that screen
3. The person page. They spend most of their time there
4. **Settings → Sources → One-time imports**, if they bring contacts from another tool
5. The docs or GitHub issues, only when they are stuck

They do not read the docs first. If a screen needs the docs, the screen failed.

## Cares about, in order

1. **True data**: the tool never forces them to enter something that they do not know
2. **Easy entry and edit**: a phone number or an email goes where they expect it
3. **Their own model of people**: a friend's child is a detail of the friend, not a new contact
4. **Finding and copying**: search and filters return the person that they typed
5. **Getting their old data in**, without repeated manual work

## Does not care about

- MCP, API keys, and self-hosting
- The graph and the map, before they have enough people
- Empty profile fields. A reminder to complete them feels like work

## Knows and does not know

- Knows how other tools do it, and expects the same here.
- Does not know that an icon that starts a call is also the place to edit the number.
- Does not know the difference between a group, a tag, and a relationship on the first day.

## Intended path

1. Sign in, and add or import the first people.
2. Open one person. Add contact details, a note, and a relationship.
3. Log an interaction with two people.
4. Return a week later, find a person in seconds, and correct a detail.

## Leaves when

- A required field asks for a fact that they do not have, so they must invent it
- They look for a detail on the person page and do not find where to edit it
- A search or a filter does not show a person who exists
- They must create contacts that they do not want, to record one fact
- An import makes duplicates, or loses fields without a message
- The same small friction returns for each person that they add

The setup session is the risk. They repeat each action many times, so a small problem becomes a large one.

## Evidence

| Label      | Claim                                                                                                                                                                                              |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Reported` | During setup, a required "last interaction" date forced false data into the record ([#201](https://github.com/usebondery/bondery/issues/201), fixed in 1.12.1)                                     |
| `Reported` | Phone and email were hard to find, edit, and copy, because the icons and tooltips describe an action such as a call ([#200](https://github.com/usebondery/bondery/issues/200), open on 2026-12-26) |
| `Reported` | Family members of a friend needed full contacts, and Monica does not need them ([#199](https://github.com/usebondery/bondery/issues/199), open on 2026-12-26)                                      |
| `Reported` | The participant filter did not show an existing person. The reporter tested Firefox, Brave, and Chrome ([#132](https://github.com/usebondery/bondery/issues/132), fixed in 1.10.2)                 |
| `Reported` | People already keep a spreadsheet or phone notes ([user research](../../bondery-brand/references/positioning.md#user-research-insights))                                                           |
| `Assumed`  | The time budget, the ranking of cares, and the weekly return                                                                                                                                       |

Issues #199, #200, and #201 come from one person on one day. They are strong evidence that the problems exist. They are weak evidence of how common the problems are.

The founders in [`bondery-brand`](../../bondery-brand/references/positioning.md#user-groups) are this persona when they use the web app. Take their job and trigger from that file. The coffee-chat networkers have their own persona: [networker](./networker.md).

## Questions to ask as this persona

- What if I do not know this value?
- Where do I click to change this, and does it look like a place to edit?
- How does this feel for the thirtieth person that I add?
- Can I record this fact without a contact that I do not want?
