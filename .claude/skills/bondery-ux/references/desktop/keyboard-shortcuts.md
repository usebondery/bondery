# Keyboard shortcuts (display)

Do not use Mantine's `Kbd` from `@mantine/core` for shortcut hints in the UI. Use **`Kbd` from `@bondery/mantine-next`** — it wraps Mantine's chip with platform-aware labels via `useOs` (Ctrl vs ⌘, Shift vs ⇧, etc.).

For a command that already lives in the registry, prefer **`CommandShortcutHint`**:

```typescript
import { CommandShortcutHint } from "@/lib/commands";
```

```tsx
<CommandShortcutHint commandId="add-person" />;
```

That keeps the chip in sync with the hotkey on the command.

## Import

```typescript
import { Kbd, parseShortcutKeys } from "@bondery/mantine-next";
```

## API

```tsx
<Kbd keys={["mod", "k"]} size="xs" />;
```

Pass shortcut **tokens**, not pre-formatted strings. Use `"mod"` for the primary modifier (Ctrl on Windows/Linux, ⌘ on macOS/iOS).

## With the command registry

```tsx
<Kbd keys={parseShortcutKeys(commandHotkey("command-palette") ?? "")} size="xs" />;
```

Or use `CommandShortcutHint`. Binding lives in `CommandHotkeys` (shell) plus Spotlight (`mod+k`) and the chat composer (dictation). Display reads the same catalog.

## Rules

- Do **not** hardcode `Ctrl`, `Cmd`, or `⌘` in JSX
- Do **not** translate shortcut labels via i18n — they are OS conventions, not locale strings
- Do **not** call `useHotkeys` on a page. Add a command in `apps/webapp/src/lib/commands/`
- **Binding vs display:** the catalog defines both; `Kbd` / `CommandShortcutHint` show it

See also [global-find.md](../desktop/global-find.md) for command palette shortcuts.

## Checklist

- [ ] `Kbd` imported from `@bondery/mantine-next`, not `@mantine/core`
- [ ] `keys` uses tokens (`mod`, `shift`) — not pre-formatted strings
- [ ] Display keys match the command catalog
- [ ] No hardcoded platform-specific modifier text in JSX
