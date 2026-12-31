# Progressive disclosure

Show the minimum that unblocks the user. Add complexity when they choose to.

---

## Decision rules

| Question                              | Answer | Pattern                        |
| ------------------------------------- | ------ | ------------------------------ |
| Can you derive it from existing data? | Yes    | Do silently — no extra field   |
| Optional and rarely set at creation?  | Yes    | Edit flow, not create flow     |
| Required before proceed?              | Yes    | Ask at that moment, no earlier |

---

## Bondery examples

- **Create person** — one "Full name" field is open. A photo, and buttons that add a phone, an email or a link, are one tap away. A button goes away when its field opens, and comes back when the field is removed. An added field that stays empty is ignored. More phones, emails and links are added on the person page. Types and dates come later on the person page.
- **Social link add** — a pasted link picks its own platform. The picker is only for a username.

---

## What to avoid

- "Just in case" forms with many optional fields at creation.
- Multi-step wizards when one well-labelled field suffices.
- Advanced options beside basic ones — use "More options" or settings.
