# Global find (desktop / webapp)

Keyboard-driven discovery for laptop and PC. Principles: [search-and-discovery.md](../common/search-and-discovery.md).

---

## Components

| Surface                   | Shortcut | Role                                                |
| ------------------------- | -------- | --------------------------------------------------- |
| **Command palette**       | `mod+k`  | Nav, create actions, jump to Find person            |
| **Find person spotlight** | `f`      | Server search contacts; any trimmed non-empty query |
| **Add person**            | `c`      | Opens add contact modal                             |
| **Log interaction**       | `n`      | Opens log interaction modal                         |
| **Keyboard shortcuts**    | `?`      | Lists every command that has a hotkey               |

**Registry:** `apps/webapp/src/lib/commands/`. One definition per command (id, optional hotkey, icon, label, run). **Display:** `CommandShortcutHint` (uses `Kbd` + `parseShortcutKeys` from `@bondery/mantine-next`) — see [keyboard-shortcuts.md](../desktop/keyboard-shortcuts.md).

**Mount:** `AppShellWrapper` renders `CommandRegistryProvider`, `CommandHotkeys`, `CommandPalette`, and `PeopleSearchSpotlight`. Sidebar width is changed by dragging the navbar edge.

**Shell hotkeys:** `c`, `f`, `n`, and `?` register once on the shell. They work on every shell page. `mod+k` stays on Spotlight. Chat dictation (`mod+shift+m`) stays on the composer.

A page does not call `useHotkeys`. If an action needs a person or a list, the page calls `useProvideCommandContext` and the command reads that context.

A single-key shortcut does nothing while a visible `aria-modal="true"` overlay is open (`mod+k` still opens the palette).

---

## Command palette

- Mantine Spotlight via `CommandPalette.tsx`, actions from the registry.
- On a phone, the floating search button opens it. See [mobile-pwa-shell.md](./mobile-pwa-shell.md) rule 15.
- Show `CommandShortcutHint` on actions that have hotkeys.
- Include the Find person action (opens people spotlight).
- Navigation entries still come from `useAppNavigationLinks`, which already hides features a deployment does not offer.

---

## Find person spotlight

- `PeopleSearchSpotlight.tsx` — debounced server search (`DEBOUNCE_MS.search`).
- **"See all"** → navigate to People with `?search=` query param.
- Optimistic document title while navigating — `optimisticTitles.ts`.
- Do not pass Spotlight `shortcut` for `f`. The shell owns that key so it fires once.

---

## Hotkey rules

- `mod` = Ctrl (Windows/Linux) / ⌘ (macOS) — never hardcode in JSX.
- Bare single-key shortcuts (`c`, `f`, `n`, `?`) skip when focus is inside text inputs.
- `?` matches the produced character (`event.key === "?"`), not Shift+/.
- Do not translate shortcut labels via i18n.

---

## What to avoid

- Page-level `useHotkeys` in `apps/webapp/src`. Add the command in `lib/commands/` instead. Biome `use-command-registry` rejects a page import.
- Second command palette pattern.
- Hardcoded "Ctrl+K" strings in UI.
