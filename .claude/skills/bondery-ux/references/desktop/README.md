# Desktop UX (webapp)

Patterns for **`apps/webapp`** — laptop/PC (keyboard + pointer) and phone/PWA (touch, standalone). Expo native rules live in `../mobile/` — do not copy tabs/FAB into the PWA.

| File                                         | Topic                                                                            |
| -------------------------------------------- | -------------------------------------------------------------------------------- |
| [global-find.md](./global-find.md)           | Command palette, people spotlight, command registry                              |
| [modals.md](./modals.md)                     | `ModalFooter`, loading jobs, blocking dismiss, scroll layout, full-width fields  |
| [cancel-button.md](./cancel-button.md)       | When a dialog needs Cancel, on desktop and on a phone                            |
| [create-more.md](./create-more.md)           | Repeatable create modals, Create more switch                                     |
| [tooltips.md](./tooltips.md)                 | Mantine Tooltip: theme `multiline`, `withArrow`, `w: 300`                        |
| [pointer.md](./pointer.md)                   | Drag cursor: `grab` at rest, `grabbing` while dragging                           |
| [phone-layout.md](./phone-layout.md)         | Page content below `sm`: floating actions, sheets, icon toolbars, stacked fields |
| [mobile-pwa-shell.md](./mobile-pwa-shell.md) | Below `sm` / PWA: header logotype left, menu right, overlay from the right       |

Shared list/search/empty/loading rules: `../common/`.
