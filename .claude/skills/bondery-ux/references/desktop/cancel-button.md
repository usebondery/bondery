# Cancel button (webapp dialogs)

When a dialog needs a Cancel button, and when it does not. Read this before you pass `cancelLabel` to `ModalFooter`.

---

## The idea

Each dialog needs one clear way out. It does not need two that do the same.

- **Cancel is an answer, X is an exit.** Use Cancel when the dialog asks a question ("Delete Anna?"). Use X when the user opened the dialog to do something and can leave.
- **A button costs attention.** On a phone it also costs 52px, which is one more field above the keyboard.
- **The way out must be true.** Cancel means that nothing was changed. If something is saved, Cancel is a lie.

---

## Decide

Ask in order. Stop at the first yes.

| Question                                                                                | Footer                                                   | Example                               |
| --------------------------------------------------------------------------------------- | -------------------------------------------------------- | ------------------------------------- |
| 1. Does a job run now that the user can stop?                                           | **Cancel only.** X is hidden                             | Import, ZIP export                    |
| 2. Does the dialog ask a question before something happens?                             | **Cancel + the action**, on each screen size             | Delete a person, leave without saving |
| 3. Does each change save at once?                                                       | **No Cancel.** X closes                                  | Phones and emails of a person         |
| 4. Is there nothing to decide?                                                          | **No Cancel.** One button, or only X                     | "Your API key", keyboard shortcuts    |
| 5. Is this step 2 or later of a flow?                                                   | **Back + the action.** X leaves the flow                 | Import steps                          |
| 6. Does the dialog open on top of another one, and does X look like "close everything"? | **Cancel + the action**, on each screen size             | Fit the photo                         |
| 7. Is it a form that the user opened?                                                   | **Desktop: Cancel + the action. Phone: only the action** | Create person                         |

Row 7 differs by size for a reason. A desktop dialog has an empty place beside the main button, the pointer is already there, and Cancel balances the row. On a phone the X, a tap outside and Escape already close the sheet, and Cancel pushes the fields up.

---

## Rules

1. **Without Cancel, X must be visible.** Never remove both. A dialog that hides X outside a save or a job needs a button that leaves.
2. **Cancel, X, Escape and a tap outside do the same thing.** If one of them asks "Discard changes?", all of them ask.
3. **Cancel never saves and never undoes.** To undo a finished action, see [feedback-and-confirmations.md](../common/feedback-and-confirmations.md).
4. **While a save runs, Cancel is disabled and X is hidden.** See [modals.md](./modals.md#no-dismiss-during-blocking-state).
5. **The main button names the action.** "Delete", not "Yes". Then "Cancel" can only mean "do not delete".
6. **When the action itself is "cancel", do not write Cancel twice.** "Cancel subscription" goes with "Keep subscription".
7. **Do not add Cancel to fill the row.** One button alone is correct.
8. **Do not remove Cancel from a confirm dialog to save space.** The safe answer must be as easy to find as the dangerous one.

---

## In code

`ModalFooter` shows Cancel when it gets both `cancelLabel` and `onCancel`. For row 7, leave both out on a phone:

```tsx
const isPhone = useMediaQuery(PHONE_MEDIA_QUERY, false, { getInitialValueInEffect: false });

<ModalFooter
  actionLabel={t("AddToBondery")}
  {...(isPhone ? {} : { cancelLabel: t("Cancel"), onCancel: closeModal })}
/>;
```

`openAddContactModal` is the example. The Create more switch works with and without Cancel.

Older form dialogs still show Cancel on a phone. Change one when you work on it. Do not change all of them in one unrelated pull request.

---

## Checklist

- [ ] The footer matches the first row that fits
- [ ] X is visible, or a button leaves the dialog
- [ ] Cancel, X, Escape and a tap outside do the same
- [ ] A confirm dialog has Cancel on a phone too
- [ ] Nothing is saved when the user presses Cancel
