# Feedback and confirmations

Ask in order. Stop at the first yes.

| Question                                 | What to do                                     | Examples                                |
| ---------------------------------------- | ---------------------------------------------- | --------------------------------------- |
| 1. Did it fail?                          | Always say so, next to the control if possible | Save failed                             |
| 2. Can the user undo it?                 | Notification with Undo                         | Removed from group, tag removed         |
| 3. Is the result somewhere else?         | Notification with a link to it                 | Contacts merged, group duplicated       |
| 4. Is the result invisible?              | Short confirmation, on the button if possible  | Link copied, feedback sent              |
| 5. Did it take long enough to look away? | Update the progress notification               | Import, export                          |
| 6. Otherwise                             | Show nothing                                   | Theme, timezone, name edit, deleted row |

Supporting rules:

- **Be specific.** "Anna removed from Family", not "Success: Contact removed from group successfully". Name the thing and what happened to it.
- **Silence needs a visible change.** The screen updates at once. If the save fails, the control goes back and the user is told.

**Undo is a known gap.** It is not available yet. Plane card [MAIN-436](https://app.plane.so/bondery/browse/MAIN-436/). Until then an undoable action follows questions 3 to 6, and its confirm dialog stays. Do not add an `undo` value to the code.

This framework applies to webapp and to Expo mobile. Mobile still uses a generic error title and has not adopted the typed web template. See the mobile gaps at the end of this file.

Copy rules for titles live here. Voice and punctuation: [ux-writing.md](./ux-writing.md). Confirm dialogs: [destructive-actions.md](./destructive-actions.md). Create more: [create-more.md](../desktop/create-more.md).

---

## Web implementation

`successNotificationTemplate` in `@bondery/mantine-next` takes a discriminated union on `reason`:

| `reason`         | Question | `action`                                                                     |
| ---------------- | -------- | ---------------------------------------------------------------------------- |
| `"elsewhere"`    | 3        | Required. Names the destination.                                             |
| `"invisible"`    | 4        | Forbidden. Prefer the control when it can show the result.                   |
| `"long-running"` | 5        | Optional. Use with `notifications.update` to replace a loading notification. |

Without a reason the call does not compile. `reason: "undo"` does not compile. `reason` is not passed to Mantine. The title is the message. `description` is optional and only a second useful fact.

Biome plugins:

- `biome/plugins/use-notification-template.grit` — do not hand-roll a payload with `color` and `title`.
- `biome/plugins/no-generic-catalog-copy.grit` — English catalog values must not be only `Success`, `Error`, `Saved`, or `Couldn't complete that`, must not contain `successfully`, and must not use `(s)` plurals. The notes status `savedTitle` / `SavedTitle` and the mobile key `common.feedback.errorTitle` are the exceptions.

Failures: the title says what failed (`Couldn't delete Anna`). The description says what to do next. English uses one form: `Couldn't …`. API errors keep `getUserFacingError` for the description.

Loading: replace `notifications.hide(loading)` plus `show(result)` with `notifications.update`. When the result needs no notification, hide the loading one. Do not show a loading notification for work that is normally under one second and has a pending state on its own control.

A notification with an action stays open for `ACTION_NOTIFICATION_AUTO_CLOSE_MS`. The action is a Mantine `Button`. On a phone the button sits under the text. From `xs` it sits at the end of the row. Pass the store `id` into the template, not beside the spread, so the button can call `notifications.hide(id)`. The button has a label and no icon.

---

## How a notification behaves

A notification must never just vanish. The user should see that it will close and when.

| Rule                                                                                                                           | Why                                                                                                                                  |
| ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| **Notifications stack.** Several open notifications fold into one pile (`layout="stacked"`). Expand the pile to read each one. | One glance shows that more than one thing needs attention.                                                                           |
| **Every notification that closes by itself shows a progress line** (`withAutoCloseProgress`).                                  | The user expects the close.                                                                                                          |
| **A notification that stays has no line.** Loading or status with `autoClose: false`.                                          | A countdown that never ends would lie.                                                                                               |
| **The result replaces the loading notification.** Use `notifications.update` with a success or error template.                 | `notifications.update` merges shallowly: a field you omit keeps the loading value, so the result must set `autoClose` and `loading`. |
| **Show at most three at once** (`limit: 3`).                                                                                   | Three is enough to scan. More than three hides older toasts behind the pile.                                                         |
| **A notification that stays holds a slot.** Keep at most one of them open at a time.                                           | Three that never close fill the limit.                                                                                               |

**Implementation:** both web apps render `<Notifications {...BONDERY_NOTIFICATIONS_PROPS} />` from `@bondery/mantine-next`. Mobile uses `apps/mobile/src/lib/toast/notifications` and does not follow stacking, progress line, or the typed template yet.

---

## Two kinds of notification

The place tells the user what kind it is. The two look slightly different on purpose. Do not mix them: no top-center template in the corner, and no status card at the top.

|           | Result of an action                                 | Status or tip                                                                         |
| --------- | --------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Place     | Top center                                          | Bottom right                                                                          |
| Says      | What happened to the thing the user just changed    | What the app does by itself, its result, or a tip such as an extension update         |
| Template  | `successNotificationTemplate`, `error…`, `loading…` | `statusNotificationTemplate` with `StatusNotificationContent` as its `message`        |
| Store     | The default store                                   | `statusNotificationsStore`                                                            |
| Mark      | A round icon in the color of the result             | A color bar at the start, and no icon                                                 |
| Corners   | `xl`                                                | `md`                                                                                  |
| Button    | White, a label and no icon                          | Filled in the color of the card, `size="xs"`, a label and a small icon                |
| Text      | A title. A description only for a second fact       | A title and always a description                                                      |
| Button at | The end of the row. On a phone, under the text      | A footer under the text, at the bottom right. Never in the text row, never full width |
| Closes    | By itself                                           | Stays, except a result (`isResult`)                                                   |

`StatusNotificationContent` owns the layout of every card in the corner: description with the count at its end, then a footer with the progress bar and the buttons at the end. Do not build a second layout. The board `design/flows/status-tray.mjs` shows every card, so add a new one there.

---

## Work in the background

Work on the server that lasts longer than the page shows one card at the bottom right, a status card.

- While it works, the card has no close button and no icon. It shows a count and a progress bar, and says that the user can leave.
- When the work waits, for example because a service is down, the card turns gray and can be closed.
- Work that can pause keeps its one card. Change `isWorking` with `notifications.update`: the count goes away, the buttons grow in at the end of the footer, and the progress bar gets narrower. On a phone the bar keeps its width and the buttons open below it. Resume plays it backward. Do not replace the card with a second one.
- When it ends, a card with `isResult` replaces it, only in a tab that saw the work. It closes by itself and keeps the color of the topic.
- The color names the topic: blue is LinkedIn, green is the map. `RecommendationCard` uses the same colors, and yellow is duplicates.

Examples: `AddressPinNotificationManager`, `EnrichStatusNotificationManager`.

---

## Create more

Create more ON keeps a notification. It is `elsewhere`, with an action to the new record. Create more OFF that navigates skips the notification. See [create-more.md](../desktop/create-more.md).

A log interaction started from a page that does not show that interaction is `elsewhere`.

---

## Clipboard and autosave

Clipboard: show both results, success and failure. A browser can refuse a write, and on plain http (a self-hosted install) it has no clipboard at all.

- A button that stays on screen shows the result itself: `CopyButton`, `CopyableInput` or `CodeBlock`, or `useClipboardCopy` for a custom control. After a failure the button turns red and its tooltip opens by itself, because touch has no hover. `copyFailedLabel` is required. In the webapp pass `common` `feedback.couldNotCopy`. Do not add a toast.
- A menu item closes its menu, so it uses `copyWithNotification` in the webapp. The error title names the thing: "Couldn't copy the email address".
- Never report a copy before the write resolves.

Biome plugin `biome/plugins/use-clipboard-helper.grit` rejects `navigator.clipboard.writeText` and Mantine `useClipboard` outside the shared module.

Autosaved notes: a quiet "Saved" beside the field, not a notification.

---

## Mobile gaps

Expo native is out of scope for this change. Until it follows the framework:

- `common.feedback.errorTitle` is still the fallback error headline.
- Success toasts on mobile are not typed with `reason`.
- Loading toasts on mobile do not use `notifications.update` everywhere (group duplicate does not).
- Undo is also missing on mobile (MAIN-436).
