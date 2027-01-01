# UX writing

All user-visible copy goes through `packages/translations` — see [i18n.md](./i18n.md). This file defines **voice and structure**, not string keys. Word and sentence craft for published copy is Orwell-Hemingway in [`bondery-writing`](../../../bondery-writing/references/orwell-hemingway.md).

---

## Voice

| Rule              | Example                                                    |
| ----------------- | ---------------------------------------------------------- |
| **Sentence case** | "Add person" not "Add Person" (except proper nouns, brand) |
| **Short**         | One idea per sentence; trim filler                         |
| **Second person** | "Your contacts" not "The user's contacts"                  |
| **Active**        | "Delete group" not "Group will be deleted"                 |

---

## Success and error notifications

When to show a toast, and when to stay silent: [feedback-and-confirmations.md](./feedback-and-confirmations.md). Do not add a second success toast to that framework here.

Notification titles:

- Sentence case.
- No "successfully".
- No full stop in a title.
- No exclamation mark.
- `…` and never three dots.
- Name the thing and what happened to it.
- Failures in English: "Couldn't …".

---

## Errors

Structure: **what happened** + **what to do**. Failure toasts follow [feedback-and-confirmations.md](./feedback-and-confirmations.md).

| Bad                          | Good                                                       |
| ---------------------------- | ---------------------------------------------------------- |
| "Error 503"                  | "Bondery is temporarily unavailable. We'll keep checking." |
| Server `message` verbatim    | `getUserFacingError(error, t)` / catalog copy              |
| "Something went wrong" alone | Name the action that failed + retry or next step           |

API errors use nested envelope + `common.errors.api.{code}` — never surface raw server `message` in UI.

---

## Empty states

**Opportunity framing, not apology.**

| Bad                         | Good                                      |
| --------------------------- | ----------------------------------------- |
| "Sorry, no contacts found"  | "No contacts yet" + Add person CTA        |
| "We couldn't find anything" | "No results for '{query}'" + clear search |

See [empty-states.md](./empty-states.md).

---

## Destructive confirm dialogs

Align with [destructive-actions.md](./destructive-actions.md):

| Element            | Rule                                                                                       |
| ------------------ | ------------------------------------------------------------------------------------------ |
| **Title**          | Name the thing: "Delete {name}?" — not "Are you sure?"                                     |
| **Body**           | One sentence on permanence: "This contact and all their data will be permanently removed." |
| **Confirm button** | Verb of action: "Delete" — not "OK" or "Yes"                                               |
| **Cancel**         | "Cancel" from `common.actions`                                                             |

---

## Buttons and labels

- Prefer verbs for primary actions: Save, Add, Import, Retry.
- A placeholder shows an example or a format, never the label again — see [forms-validation.md](./forms-validation.md#placeholders).
- `aria-label` when visible label is insufficient — see mobile phone field rules in [forms-validation.md](./forms-validation.md).

---

## Ellipsis

Use `…` (U+2026), never three ASCII full stops (`...`). Biome plugins `no-three-dot-ellipsis` and `no-three-dot-ellipsis-json` reject the ASCII form.

| Use                                         | Example        |
| ------------------------------------------- | -------------- |
| Work still running                          | "Saving…"      |
| Action that needs more input before it runs | "Merge with…"  |
| Search placeholder                          | "Search…"      |
| Picker placeholder                          | "Select date…" |

Do not add an ellipsis only because the action asks for confirmation. The button stays "Delete".

---

## What to avoid

- Technical jargon in user-facing copy (HTTP status, table names).
- Blaming the user ("Invalid input").
- A success toast that repeats the screen — see [feedback-and-confirmations.md](./feedback-and-confirmations.md).
