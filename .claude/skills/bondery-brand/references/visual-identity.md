# Visual identity

## Shapes: rounded

Bondery is rounded, like its logo. This is true for every shape we draw: icons, badges, buttons, cards and images.

- Line ends and corners are round (`stroke-linecap="round"`, `stroke-linejoin="round"`). A dot is a circle.
- No square bars. An exclamation mark or a pause sign has round ends.
- Keep a small glyph to one simple shape. Remove a detail that is not clear at 16px.

## Status colours

`BRAND_STATUS_COLORS` in `@bondery/branding/colors` holds them. Do not write a hex value in an app or a script.

| Token     | Meaning                        | Mantine `color` |
| --------- | ------------------------------ | --------------- |
| `success` | Done                           | `green`         |
| `warning` | The user must act              | `yellow`        |
| `danger`  | Failed, stopped or destructive | `red`           |
| `info`    | In progress, or good to know   | `blue`          |
| `neutral` | Nothing to do: paused, waiting | `gray`          |

- In a Mantine component use the `color` name. A test keeps both the same.
- On `warning`, draw text and glyphs in `BRAND_INK_COLOR`. White is not readable on yellow.
- Colour never stands alone. Add a glyph or a word.
