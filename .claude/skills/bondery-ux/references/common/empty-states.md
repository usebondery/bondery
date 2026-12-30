# Empty states

Every empty surface must answer two questions:

1. **What happened?** — zero contacts, no search matches, all caught up, nothing to fix.
2. **What can I do?** — one obvious next step.

**Every empty page has a CTA.** A page from the main menu, or the main list of a detail page, never shows only text when it has no items. It shows a drawing, a title, one sentence and one main button. In the webapp, `EmptyState` requires the `action` prop, so the rule holds in code.

Opportunity framing, not apology. See [ux-writing.md](./ux-writing.md).

---

## Tiers

| Tier                | When                                                               | Pattern                                                         |
| ------------------- | ------------------------------------------------------------------ | --------------------------------------------------------------- |
| **Actionable**      | Primary surfaces (People, Groups, Keep-in-touch, Chat, onboarding) | Drawing + title + one sentence + **one CTA (required)**         |
| **Informational**   | Modals, filters, secondary panels                                  | Short dim text; CTA only if there is a clear action             |
| **Search no-match** | User typed a query                                                 | "No results for …" + suggest clearing search or different terms |

**Rule:** If the user landed here expecting work (main nav destination), use **actionable**. If they narrowed a list themselves, **informational** is enough.

---

## Bondery examples

| Surface                                 | Good pattern                               |
| --------------------------------------- | ------------------------------------------ |
| **People — no contacts**                | Import first, create person second         |
| **People — no search matches**          | Name the query; clear search affordance    |
| **Keep-in-touch — all caught up**       | Positive framing + optional link to People |
| **Chat — new session**                  | Suggested prompts to start                 |
| **Groups — empty**                      | CTA to create a group                      |
| **Interactions — empty**                | CTA to log an interaction                  |
| **Group without people**                | CTA to add people                          |
| **Fix & merge — no duplicates**         | CTA to look again                          |
| **Import preview — no selectable rows** | Explain why (duplicates) + back/close      |

---

## Implementation

- **Web pages:** `EmptyState`, see the next section.
- **Web tables:** `DataTable` `emptyStateMessage` is for a search or a filter without a match. When the list itself is empty, replace the table with `EmptyState`.
- **Mobile lists:** `ContactsScreenList` — distinguish empty book vs empty search.
- Reuse production components in previews (e.g. chip rows), not one-off mockups.

---

## Empty pages (webapp)

Use `EmptyState` (`components/shell/message/EmptyState.tsx`) below the `PageHeader`.

- `art`: a drawing made for that page: `people`, `groups`, `members`, `interactions`, `keepInTouch`, `graph`, `duplicates`, `hidden` or `tags`. Do not reuse one for another type, and do not use a plain icon. Add a new one to `emptyDrawings.tsx`.
- A drawing says two things: the type (a folder, a calendar, an address book) and that it is empty. Dots outline the place that waits for the first item.
- `title`: what is not there, such as "No groups yet". `text`: one sentence on what appears here or why it helps.
- `action`: the main pill button with an icon. It does the first step itself. Use a link only when the step is on another page. Use the label and icon that the header action has.
- `secondaryAction`: optional, an outline button. Add it only when there are two common ways to start. `action` is the one that gives the person the most at once: People leads with Import contacts, because a whole contact book beats one person, and Create person is second.
- Hide the count, sort, search and filter while the page is empty. Keep a control that changes what the page shows, such as Active and Hidden. The header actions stay in their place.
- The component fills the rest of the page and centers itself. Do not add a height or a margin.
- Wait for the data. Do not show it while the list loads, and not when a search or a filter is on.
- The motion plays once. When the action can end with the same empty page, change `artKey`, so the person sees an answer.
- Text goes in the `EmptyPage` catalog, in all locales.

---

## Missing pages (webapp)

An address that leads to nothing keeps its URL and the app menu. Do not redirect to a list with a toast: the person came from a bookmark, an email or an assistant, and the reason would disappear with the toast.

- Use `MissingPage` (`components/shell/message/`) with a `kind`: `person`, `group`, `chat`, `settings` or `page`. A server page calls `notFound()` and the nearest `not-found.tsx` renders it.
- One drawing for each kind, in the style of the login drawings. The motion plays once. Dots mark what is gone.
- One pill button with an icon. It leads to the list or the start of that area.
- The same words for a deleted item and for an item of another account. Never tell which one it is.
- An ID that is not a UUID is "not found", so check it before the request.
- A failed server or network is not "not found". Throw the error, and `QueryLoadError` offers Retry.
- After a person deletes an item, go to the list with `router.replace`, so Back does not open the deleted item.

---

## What to avoid

- An empty page with no CTA ("No data"), or with a gray line of text in place of `EmptyState`.
- Two buttons of the same weight, or more than two, in the empty state.
- Apologetic copy ("Sorry, nothing here").
- Success toast when navigating to an empty state the user caused (e.g. deleted last item — the empty view is the feedback).
- Different empty copy per platform for the same concept — keep mental model aligned; layout may differ.

---

## Missing pages (website and docs)

- Both use `UnansweredChat` (`apps/website/src/components/not-found/UnansweredChat.tsx`): our message was read, and no answer comes. Keep the bubble flat, without a gradient, shine or shadow.
- The joke is in the drawing and the heading. The text says what may be wrong, and the browser tab says "Page Not Found".
- Translate the joke, not the words: use the phrase for an unanswered message that people say in that language.
- Website: Back to Home, then Contact us, as pill buttons of the same width, one below the other on every screen size.
- Docs: the sidebar stays. Below the text come search and three links: Getting started, How-to guides and Self-hosting.
