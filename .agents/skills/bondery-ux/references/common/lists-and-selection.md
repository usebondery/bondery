# Lists and selection

Most CRM work happens in lists. Long lists must be **findable**, **selectable**, and **paginated** without custom one-offs.

Platform-specific mechanics: [mobile/lists-selection.md](../mobile/lists-selection.md), web `DataTable` below.

---

## When to use which primitive

| Primitive                | Use when                                                                         |
| ------------------------ | -------------------------------------------------------------------------------- |
| **`DataTable`** (web)    | Sortable, searchable, selectable tabular data — People, import previews          |
| **Timeline cards** (web) | Interaction history on the Interactions page, a person tab, and the home preview |
| **Card grid** (web)      | Visual browse — Groups                                                           |
| **`FlashList`** (mobile) | Sectioned contact lists, large local-first datasets                              |
| **Simple stack**         | Short fixed lists (< ~10 items), settings rows                                   |

---

## Search on long lists

**Rule:** If the list can grow beyond what a user can scan (~20+ items), add search.

| Scope               | Pattern                                                                                                                                                 |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Server-side**     | Debounce with `DEBOUNCE_MS.search` (600ms); pass `search` to API                                                                                        |
| **Client-side**     | `DEBOUNCE_MS.localFilter` (200ms); filter in memory                                                                                                     |
| **URL persistence** | Encode sort/filter/search in query params when state should survive refresh (pairs with [page-navigation-resume](../product/page-navigation-resume.md)) |

Search fields are **not** submit forms — do not wire Done/Enter to mutate on mobile settings search.

---

## Selection model

When rows are selectable:

| Capability          | Web (`DataTable`)                                      | Mobile                                                                       |
| ------------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------- |
| Enter selection     | Checkbox column. Phone list: press and hold, or Select | Long-press row                                                               |
| Range select        | Shift+click                                            | Drag across rows ([mobile/lists-selection.md](../mobile/lists-selection.md)) |
| Select page         | Header checkbox                                        | Header control in selection mode                                             |
| Select all matching | `IconChecks` / select-all-total                        | `ContactsSelectionHeader` select-all-total                                   |
| Bulk actions        | Bulk bar above table                                   | `FloatingActionBar`                                                          |
| Exit selection      | Clear selection control. Phone list: Done              | Done / back                                                                  |

**Count rule:** the count above a list is `pagination.totalCount`, the number of matches. Never show the number of rows loaded so far.

**One-person and two-person actions:** Share needs one selected person and Merge needs two. They stay in the bulk bar and are disabled with a reason at any other count. `ContactsTable` does this, so a page passes only `onShare` and `onMergeSelected`.

**Selection state:** use `useContactsSelection`. It covers one row, a Shift range, all loaded rows and every match.

**Gmail rule:** drag-to-select and shift-range should feel continuous — no per-row tap marathon.

---

## Add action in the section header

When a titled section lists resources the user can add to — Passkeys, CardDAV devices, API keys — the **add button sits on the title's level, right-aligned**, never at the bottom of the list.

- The button stays in one place and visible without scrolling, however long the list grows.
- Render the section header even when the list is empty, so a new account can add the first item.
- On webapp this is a `Group justify="space-between"` with the title on the left and the button on the right — see `PasskeysBlock` and `CardDavDevicesList`.
- A `Tooltip` around a disabled add button must wrap a shrink-wrapped element (`span`/`Box`) inside that `Group`. Do not leave the wrapper as a direct child of a vertical `Stack`: it stretches to full width and the tooltip fires beside the button, not on it.

---

## Bulk actions

- Show **selected count** in the bulk bar.
- **Destructive bulk** (delete) → always confirm — see [destructive-actions.md](./destructive-actions.md).
- Disable bulk actions while any selected row cannot perform the action.
- Web reference: `PeopleClient.tsx`, `ContactsTableV2.tsx`, `contactActionBuilders.ts`.
- Mobile reference: `ContactsSelectionActionBar.tsx`, `ContactsSelectionDialogs.tsx`.

---

## Pagination

- A paginated API uses server `pagination.hasMore`. See [api-design.md](../../../bondery-api/references/api-design.md). A shell `DataTable` list loads the next page with the shell intersection sentinel. Do not render a Load more button in `DataTable`. Do not use fake page numbers.
- Server `hasMore` is the source of truth. Do not infer the next page from the client page size.
- People uses `useContactsInfiniteQuery`. Group members use `useGroupMembersInfiniteQuery`.
- The interactions timeline is not a `DataTable`. It uses the same sentinel.

---

## Load more

Use one rule for the scroller that owns the list.

- A dropdown scroller calls `onBottomReached` on `ScrollArea.Autosize`.
- A shell page list uses one intersection sentinel. The observer root is the shell viewport. The root is not `window`. People, group members, the interactions timeline, and the person interactions tab use this sentinel.
- When the shell viewport is missing, show one explicit button. When the next page fails, show an explicit retry link. The observer does not retry by itself.
- A short preview stays a fixed first page. The home preview stays that first page.
- Virtualize a list only when the mounted row count is the problem. Do not add a second page scroller.

---

## What to avoid

- Custom selection state per page — extend `DataTable` or mobile selection store.
- Select-all that only selects the current page without indicating total scope.
- Bulk delete without confirmation.
- Search that fires on every keystroke without debounce (server routes).
