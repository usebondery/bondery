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
- A selected row fades too: its color, and the check over the photo. Keep both layers in the DOM and change their opacity. A layer that mounts on selection cannot fade out.
- Do not animate `cursor` or `pointer-events`. They are not visual.

---

## Every state, both ways

A component has more states than hover and disabled: a file over a dropzone, selected, open, loading, saved, error. Each change that the user can see needs a transition, in and out.

1. **List the states** of the component, and the changes between them. Include the way back: the file leaves, the menu closes, the error goes.
2. **Keep the layer mounted** and switch it with a data attribute, such as `data-drag-over`. `{isDragOver ? <Overlay /> : null}` cannot fade, because an element that is not there has no state to fade from. Use Mantine `Transition` when the layer is expensive or takes the focus.
3. **Move all parts of one change together.** They use the same token and start at the same time. When one part takes the place of another, the first fades out while the second fades in.
4. **Show one signal at a time.** A layer that covers a control hides the small marks on that control, such as a badge.
5. **Interrupt it.** Start the change and go back before it ends. It must turn around from where it is, without a jump.

A transition is not appropriate when the user waits for it or does not see it:

- text that the user types, and the result of a keyboard shortcut that runs many times
- a page or a list that replaces another one
- a large movement when the system asks for reduced motion. Keep the fade.

A screenshot does not show a missing transition. Watch each change in the browser, or check in a Playwright test that the layer is in the DOM at rest with `opacity: 0`.

---

## Mantine

Mantine `Button` swaps `color` and `background` to the `--mantine-color-disabled-*` values. It does not set opacity. With `--control-transition` on the root, that swap fades.

`Tooltip`, `Modal`, `Popover`, and `Progress` keep their own `transitionProps` in `theme.ts`. Those are open and close motion. They are not enable and disable motion.
