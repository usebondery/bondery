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

## Checklist

- [ ] No `multiline`, `withArrow`, `w`, or `maw` on `<Tooltip>` unless overriding the theme
- [ ] Person-card / custom-label tooltips keep a max width so a long headline truncates (`PersonCard` is 300px)
- [ ] `HelpButton` does not pass `withArrow`; `tooltipMaxWidth` only when the default 300px is too narrow
