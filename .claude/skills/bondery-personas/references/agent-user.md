# Agent user

> "I just left a coffee chat. I tell my assistant what happened, and it goes into Bondery."

|                 |                                                                        |
| --------------- | ---------------------------------------------------------------------- |
| **Job**         | Give their AI the context of everyone they know, and never open a form |
| **Trigger**     | Asked an assistant "who do I know at this company?" and got nothing    |
| **Device**      | A phone, in an assistant app. A laptop for the first setup             |
| **Time budget** | Thirty seconds between two meetings                                    |
| **Skill**       | Good with AI assistants. Not a developer. Does not know what MCP means |

This is the first user group in [`bondery-brand`](../../bondery-brand/references/positioning.md#1-ai-native-contact-aggregators-agents-and-mcp). That file owns the message. This file owns the behavior.

This persona has two readers: **the human**, who sees only the chat, and **the assistant**, which reads tool descriptions, results, and errors. Check both.

## Sources they open, in order

**The human**

1. The assistant's connector directory, or **Settings → Two-way connections → AI assistants** in Bondery
2. The consent screen
3. The chat. After setup, it is almost the only interface that they see
4. The Bondery web app or [mobile app](../../../../docs/apps/mobile-app.mdx), to check that a save was correct
5. The [MCP page](../../../../docs/apps/mcp.mdx), only when something fails

**The assistant**

1. The server instructions, tool names, and tool descriptions
2. The skills in `llm-plugins/src/skills/`
3. Tool results, and the `agent_message` and `doc_url` of an error

## Cares about, in order

1. **The right person**: no wrong match, and no duplicate
2. **It was saved**: the reply says what changed, in one line
3. **Speed**: one message in, one answer out, few questions
4. **Control**: nothing is deleted or sent without a yes
5. **Privacy**: they know what the AI company can read

## Does not care about

- Tool names, scopes, OAuth, and protocol versions
- Settings pages, themes, and keyboard shortcuts
- Empty fields. A name and one note make a useful contact

## Knows and does not know

- Knows how to talk to an assistant, with typos, half sentences, and voice input.
- Does not know if a failure comes from Bondery, the assistant, or the network.
- Does not know the difference between **Read only** and **Full access** until a save fails.
- Does not know which features exist only on the web.

## Intended path

1. Connect once: open the directory, sign in, choose an access level.
2. Ask one question about a real person, and get a correct answer.
3. After a meeting, dictate one message. The assistant finds the person, saves the interaction, and confirms.
4. Before a meeting, ask for a briefing.
5. Each week, ask who to contact.

## Leaves when

- Sign-in fails, or the connect step asks for a URL or a term that they do not know
- The assistant picks the wrong person and writes to that person
- The assistant asks three questions to save one note
- A save fails after a long message, and the message is lost
- The phone shows less than the assistant said it saved, so they lose trust
- The first question returns nothing, because no contacts were imported yet

They do not report the problem. They stop asking the assistant about people.

## Evidence

| Label      | Claim                                                                                                                                                                                          |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Observed` | The mobile app does not show the interactions timeline, so a logged coffee chat is not visible there ([mobile docs](../../../../docs/apps/mobile-app.mdx), checked 2026-12-26)                 |
| `Observed` | **Read only** is the default level, so the first save needs a new consent ([MCP docs](../../../../docs/apps/mcp.mdx), checked 2026-12-26)                                                      |
| `Reported` | People with many coffee chats keep a spreadsheet or phone notes, and stop when a tool needs discipline ([user research](../../bondery-brand/references/positioning.md#user-research-insights)) |
| `Assumed`  | Phone-first use, the time budget, the ranking of cares, and the silent exit. No public issue comes from this persona                                                                           |

## Questions to ask as this persona

- If two people have this first name, what happens?
- How do I know that it was saved, without opening Bondery?
- Does this work with one thumb and a bad connection?
- When it fails, does the assistant tell me what to do next in plain words?
