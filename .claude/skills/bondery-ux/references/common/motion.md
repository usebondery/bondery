# Motion

One motion for interactive controls. A state change fades. It does not jump.

---

## Tokens

`packages/mantine-next/src/styles.css` defines:

| Token                  | Value                                              | Use                           |
| ---------------------- | -------------------------------------------------- | ----------------------------- |
| `--transition-time`    | `200ms`                                            | Every control transition      |
| `--transition-ease`    | ease-in-out                                        | Every control transition      |
| `--control-transition` | colour, border, shadow, opacity, transform, filter | The whole list                |
| `--disabled-opacity`   | `0.5`                                              | Opacity of a disabled control |

Do not write a new `transition:` list per component. Use `var(--control-transition)`.

---

## Rules

- Put the transition on the control in every state. When it sits only on `:not(:disabled)`, the disabled look snaps.
- Gate the movement on the enabled state: `:hover:not(:disabled)`, `:active:not(:disabled)`. A disabled control does not scale.
- Use `var(--disabled-opacity)` for the disabled opacity. Do not hardcode `0.45`, `0.5`, or `0.6`.
- Do not animate `cursor` or `pointer-events`. They are not visual.

---

## Mantine

Mantine `Button` swaps `color` and `background` to the `--mantine-color-disabled-*` values. It does not set opacity. With `--control-transition` on the root, that swap fades.

`Tooltip`, `Modal`, `Popover`, and `Progress` keep their own `transitionProps` in `theme.ts`. Those are open and close motion. They are not enable and disable motion.
