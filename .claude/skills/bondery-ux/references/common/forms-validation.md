# Forms — validation (common)

Do not let users submit a form that cannot succeed. Disable primary action until valid.

Mobile sheet implementation: [../mobile/forms.md](../mobile/forms.md). Mobile phone layout: [mobile/action-sheets-and-keyboard.md](../mobile/action-sheets-and-keyboard.md).

---

## Rules

- **Required fields:** disable Save / Add until non-empty and format-valid.
- **Inline errors:** after blur or submit attempt — not aggressive on first keystroke.
- **One handler** for button tap and keyboard submit (mobile Done key).

---

## Required and optional marks

Ask for less first. Then mark only the exceptions.

Count only the fields that the user can leave empty. A field that starts filled and cannot stay empty does not count: a color, an emoji, a type with a default, a slider.

Stop at the first match:

1. **The field can go, or can come later.** Remove it. A required field needs a reason.
2. **The value saves inline or automatically** (person page, settings). No marks. Show an error when the user clears a required value.
3. **One field counts.** No mark. The disabled button shows that the field is needed.
4. **All fields that count are required, or none is.** No marks.
5. **Most fields that count are required.** Put "(optional)" in the label of each optional field. No asterisks.
6. **Most are optional, or the split is even.** Put an asterisk on each required field. No "(optional)".

Do not use the two marks in one form. Do not put "optional" in a placeholder: it goes away when the user types.

| Form             | Fields that count                               | Marks                |
| ---------------- | ----------------------------------------------- | -------------------- |
| Create API key   | Label                                           | None                 |
| Add relationship | Person and type, both required                  | None                 |
| Feedback         | Two text fields, both optional                  | None                 |
| Log interaction  | Title and participants required, notes optional | "Notes (optional)"   |
| Add person       | Name required, LinkedIn optional                | Asterisk on the name |
| Add group        | Label required, description and people optional | Asterisk on label    |

### In Mantine

- Asterisk: `required`. It draws the asterisk and tells a screen reader that the field is required.
- Required field in a form with no asterisks: `required withAsterisk={false}`.
- Do not use `withAsterisk` alone. It draws the asterisk, but a screen reader does not know that the field is required.
- Put `noValidate` on a `<form>` that has a `required` field. Without it, the browser shows its own message before ours.
- A shared input does not set `required` or `withAsterisk` itself. The form decides, because the mark depends on the other fields.

### In the mobile app

The shared mobile fields cannot show an asterisk, and most have only a placeholder. Add a visible label before you add a mark.

---

## Webapp

- Mantine forms: disable submit until `form.isValid()` or equivalent `canSubmit`.
- Modal primary: `actionLoading` + `disabled` on invalid.
- Start date and end date: the later field disables days before the start day. The earlier field disables days after the end day. See [date-inputs.md](../desktop/date-inputs.md).

---

## Mobile

Derive `canSubmit` at render:

```tsx
const canSubmit = trimmedValue.length > 0 && EMAIL_REGEX.test(trimmedValue);
const primaryAction = { onPress: handleSave, disabled: !canSubmit, loading: isSubmitting };
```

Validate unmasked phone digits, not formatted display.

---

## What to avoid

- Enable submit then reject in handler with only a toast.
- Loading on button without disabled state during submit.
- Different validation on keyboard submit vs button tap.
- An asterisk on each field, or on a field that always has a value.
- An asterisk and "(optional)" in one form.
