# Feedback and confirmations

Do not add success notifications (toasts, banners, snackbars, modals) when the user can already see that the action worked. The visible result **is** the confirmation.

---

## Where a message goes: event, state, or field

Ask one question first: **is this an event, or a state?**

| The message is                                              | It means                     | Put it in                                                 | Example                                                                         |
| ----------------------------------------------------------- | ---------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------- |
| An **event**: the result of what the user just did          | "This happened a moment ago" | **Toast** (`@bondery/mantine-next` notification template) | "Can't reach Bondery. Check your internet connection, then try again."          |
| A **state**: true about this screen until something changes | "This is so now"             | **Alert** in the page                                     | "LinkedIn could limit your account." An app version that is too old to continue |
| An **input error**: the user fixes it in one field          | "Change this value"          | **The field** (`error` prop)                              | "bondery.example.com isn't a Bondery server."                                   |
| **No content**: the page itself could not load              | "There is nothing to show"   | **The page**, with a retry button                         | The settings page could not load                                                |

### Why a result is not an alert

- **It goes out of date.** "Can't reach Bondery" was true when the request failed. The network comes back, and an alert still says it. A toast has the life of the event: it arrives, the user reads it, it leaves.
- **It moves the button.** An alert that appears above the primary button pushes it down at the moment the user wants to press it again. A toast lies over the page, so nothing moves. See [layout-stability.md](layout-stability.md).
- **It wears out real warnings.** An alert means "read this before you decide". If every failed request looks the same, people stop reading them, and the one that matters is lost.
- **It looks like content.** An alert in the page reads as part of the screen, not as an answer to the click. The user cannot tell what caused it.

### Rules for a result toast

1. **The way out stays on the page.** A toast closes after 6 seconds. The retry button, the link to copy, or the setting must stay where it was. Never put the only recovery in a toast.
2. **Say what happened and what to do next**, in one or two short sentences. The title names the result. The description helps.
3. **Give one kind of result one `id`.** A second failure replaces the first. Close the toast when the user tries again, so an old error never sits next to a new attempt.
4. **Do not repeat it.** The same message must not also be an alert, a field error, or red text in a row.
5. **Show it to a person who is looking.** If the window is hidden, show the toast when the window opens again, or use a system notice.
6. **Leave focus alone.** The toast is announced as a live message. Focus stays on the control that the user pressed.

### When a failure is not a toast

- The user must read it to make a decision: use an alert, and keep it.
- The user cannot continue until something changes, and the next step is a different one: use an alert, and change the button to that step ("Update Bondery Bridge").
- The value in a field is wrong: use the field error, keep the typed text, and move focus to the field. A toast is far from the field and closes while the user types.

---

## Skip success feedback when

| Pattern                               | Confirmation the user already sees       | Bondery examples                               |
| ------------------------------------- | ---------------------------------------- | ---------------------------------------------- |
| **Navigation after create**           | The new screen opens                     | Mobile: create contact sheet → `/contact/[id]` |
| **Outage / session resume**           | Same page reappears (filters intact)     | Webapp: unavailable → auto-return              |
| **Inline control update**             | Selected value, toggle, or theme updates | Mobile: theme / language / timezone            |
| **Optimistic local preference**       | Control reflects new value instantly     | Mobile: group sort order (local only)          |
| **Sheet closes into updated context** | Parent list or detail shows new state    | Social link saved on contact detail            |
| **Settings preview updated**          | Preview component changed                | Mobile `SettingsPreviewSection`                |

**Rule:** If the user can answer "did it work?" by looking at the screen they are already on, do **not** also show "Saved", "Success", or "Updated".

---

## Still show feedback when

| Situation                       | What to show                                                                                           |
| ------------------------------- | ------------------------------------------------------------------------------------------------------ |
| **The action failed**           | Always. A result is an error toast, a wrong field value is a field error. See the section above        |
| **Success is invisible**        | Background sync, **copy to clipboard**, email sent, export downloaded                                  |
| **Success is easy to miss**     | Subtle off-screen change, no navigation                                                                |
| **Destructive or irreversible** | Optional brief confirmation before; error if it fails                                                  |
| **Create more is on**           | Success toast required even if the off path navigates. See [create-more.md](../desktop/create-more.md) |

**Copy buttons:** Clipboard has no visible UI change — always show brief success toast. Error toast if copy fails.

---

## Offer a way to the result when it is not on screen

When a create or update succeeds and the user stays where they were, the result
is invisible. Add an **action** to the success notification that opens it.

This is not a repeat of the confirmation. The toast says what happened; the
action is the shortcut to the thing that changed.

| Operation                               | Action                  |
| --------------------------------------- | ----------------------- |
| Merge two contacts                      | **View merged contact** |
| Create a record while staying on a list | **View {record}**       |
| Duplicate a record                      | **View copy**           |

Rules:

- **Name the destination.** "View merged contact", not "Open" or "Details".
- **Skip it when you navigate.** If the flow already opens the result, the destination is the confirmation. Do not navigate and also show an action.
- **One action.** A second action turns the toast into a menu. Offer recovery in the error toast instead.
- **Keep the toast short-lived.** The action is a convenience, never the only path. The record stays reachable from its list.

**Implementation:** pass `action` to `successNotificationTemplate` (or any
`@bondery/mantine-next` notification template). The action renders below the
description. `loadingNotificationTemplate` takes no action: it is replaced by a
success or error notification that carries it.

---

## How a notification behaves

A notification must never just vanish. The user should see that it will close and when.

| Rule                                                                                                                                                                                                                                                                                   | Why                                                                                                                                                                    |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Notifications stack.** Several open notifications fold into one pile (`layout="stacked"`). Expand the pile to read each one.                                                                                                                                                         | One glance shows that more than one thing needs attention, and the screen does not fill with toasts.                                                                   |
| **Every notification that closes by itself shows a progress line** (`withAutoCloseProgress`). The line runs out as it closes.                                                                                                                                                          | The user expects the close. A notification that disappears without a sign looks like a bug, or like something they missed.                                             |
| **A notification that stays has no line.** A loading or status notification that code closes sets `autoClose: false`; `loadingNotificationTemplate` and `statusNotificationTemplate` do it for you. A loading notification covers work with no known end, such as deleting an account. | A countdown that never ends would lie.                                                                                                                                 |
| **Do not turn the line off for one notification.** If it should not close by itself, use `autoClose: false`.                                                                                                                                                                           | One rule is easier to learn than two.                                                                                                                                  |
| **The result replaces the loading notification.** Use `notifications.update` with a success or error template. Those templates set `autoClose`, so the countdown starts when the result appears.                                                                                       | `notifications.update` merges shallowly. A payload without `autoClose` would keep `false` and stay open for good.                                                      |
| **Show at most three at once** (`limit: 3`). More wait in a queue and appear as earlier ones close.                                                                                                                                                                                    | The rule of three: people take in about three items at a glance. A fourth and fifth add clutter and cover the page, and the user reads none of them. Five is too many. |
| **A notification that stays holds a slot.** Keep at most one of them open at a time.                                                                                                                                                                                                   | Three that never close fill the limit, and every other notification would wait in the queue for good.                                                                  |

The default time is 6 seconds. Give a notification with an action, or one the user must read twice, a longer `autoClose`, never a shorter one.

**Implementation:** both web apps and Bondery Bridge render `<Notifications {...BONDERY_NOTIFICATIONS_PROPS} />` from `@bondery/mantine-next` (`WebappMantineProvider.tsx`, `mantine-shell.tsx`, the Bridge `AppProviders.tsx`). Change the behavior there, in one place. Mobile uses its own toast (`apps/mobile/src/lib/toast/notifications`) and does not follow this section.

---

## Implementation

- **Mobile:** `notifications` from `apps/mobile/src/lib/toast/notifications` for errors and invisible successes only.
- **Webapp, website, and Bondery Bridge:** Mantine `notifications` with the shared templates — same rule.
- **Settings:** Changing a select/toggle is self-confirming. Revert control + error on API failure.
- **Avoid double confirmation:** Do not combine "navigate to result" **and** "success toast". Create more **on** is not double confirmation (no navigate; an empty form is not proof). Create more **off** keeps skip-toast-when-navigate. Do not add toasts to an off path that already navigates just because the on path needs one.

### Quick check before adding a success toast

1. Does the screen or control already show the outcome?
2. Did we navigate the user to the result?
3. Would the toast only repeat what they already know?
4. Is Create more on? If yes, always show a success notification.

If yes to any of 1–3 — skip the success notification. Step 4 overrides that skip.

---

## Async duplication — loading notification, then success or error

Duplicating an entity (group, interaction, etc.) has no immediate on-screen change. Show **loading notification immediately**, then **update the same notification** to success or error.

| Phase              | What to show                                                |
| ------------------ | ----------------------------------------------------------- |
| **Request starts** | Loading toast — `common.feedback.duplicating` + description |
| **Success**        | Update same toast to success                                |
| **Failure**        | Update same toast to error                                  |

**Webapp:** `notifications.show` + `notifications.update` with returned `id` and `@bondery/mantine-next` templates.

**Mobile:** same `show` + `update` API on `notifications` from `apps/mobile/src/lib/toast/notifications`. Loading toasts are available; group duplicate on mobile does not use them yet.

**Reference:** `GroupsClient.tsx`, `useGroupDetailActions.tsx`, `InteractionsClient.tsx`, `PersonInteractionsSection.tsx`, `HomeClient.tsx`.
