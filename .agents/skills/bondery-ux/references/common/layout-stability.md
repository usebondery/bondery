# Layout stability

A control that updates a number, a label, or sibling content must not move other controls.

A press, a toggle, a count, or a loading label stays in the same place. Neighbors do not jump.

---

## Rules

- Keep the same items visible when a mode changes. Disable an item that does not apply. Do not remove it if removal shrinks a column or recenters the rest.
- Reserve width for a number that can grow (`9` → `10`, `-1` → `-365`). Use `tabular-nums` and a fixed `ch` width, or `min-width` on the control.
- Keep a button’s box when its label changes (loading text, a count). Do not let a shorter spinner or a longer verb shift the row.
- A checkbox, switch, or segmented control that reveals extra copy must not collapse the layout when that copy hides. Reserve the space, or put the extra copy where it cannot push siblings.

---

## Date picker

The Without year checkbox keeps every preset in the list. Last year is disabled. Today, tomorrow, and the other day offsets stay clickable. See [date-inputs.md](../desktop/date-inputs.md).

---

## What to avoid

- Hide five of six presets so the last button jumps to the middle of the calendar.
- Swap `Save` for a spinner that is narrower than the button.
- Let a badge count from `9` to `10` widen a toolbar and shove the next control.
