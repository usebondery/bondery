# Tooltips (desktop)

Mantine `Tooltip` on **webapp and website** only. Mobile does not use this component.

## Theme defaults

`bonderyTheme` in `packages/mantine-next/src/theme.ts` sets:

- `multiline: true`
- `withArrow: true`
- `w: "auto"`
- `maw: 300`

Do **not** pass `multiline`, `withArrow`, `w`, or `maw` at the call site unless you need a different value.

```tsx
<Tooltip label={t("...")}>
```

Override `maw` when the default 300px wrap is wrong. Override `w` only when the tooltip must not shrink-wrap (rare). `PersonAvatarTooltip` uses the theme max width. `PersonCard` is 300px wide so a long headline truncates.

`HelpButton` uses the theme max width. Pass `tooltipMaxWidth` only to override `maw`.

## Disabled controls

A disabled control needs a tooltip that says why it is off and what to do next.

- Use `data-disabled` and `aria-disabled`, not `disabled`. A disabled element gets no focus and no pointer events, so the tooltip never opens on it.
- When a phone can show the control, pass `events={{ focus: true, hover: true, touch: true }}`. By default a tap does not open a tooltip.

Use `ActionButton` from `@bondery/mantine-next` for a button. It has no `disabled` prop: pass `disabledReason`, and it does all of the above. Use `loading` while the action runs. In a dialog, pass `actionDisabledReason` to `ModalFooter`. The Biome rule `use-action-button` rejects the raw Mantine `Button` in Bondery Bridge.

Write the reason as a fact, such as "The server address is missing." Do not repeat the button label.

Example: `HermesLink` in `McpInstallLinks.tsx`.

## Checklist

- [ ] A button uses `ActionButton` with `disabledReason`, never a bare `disabled`
- [ ] A disabled control explains itself, and the tooltip opens on a tap when a phone can show it
- [ ] No `multiline`, `withArrow`, `w`, or `maw` on `<Tooltip>` unless overriding the theme
- [ ] Person-card / custom-label tooltips keep a max width so a long headline truncates (`PersonCard` is 300px)
- [ ] `HelpButton` does not pass `withArrow`; `tooltipMaxWidth` only when the default 300px is too narrow
