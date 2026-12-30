# The wireframe kit

The kit lives in `design/kit/`, not in this skill, because skills are copied to a second folder.

| File                                         | What it has                                                       |
| -------------------------------------------- | ----------------------------------------------------------------- |
| `design/flows/*.mjs`                         | One file per board                                                |
| `design/kit/index.mjs`                       | The pieces. The comments there explain the options                |
| `packages/branding/src/assets/sign-in/*.svg` | The two-tint drawings for sign-in pages                           |
| `design/kit/*.css`                           | The styles: `board`, `screen` and `app`. Classes start with `wf-` |
| `design/kit/page.mjs`                        | Puts the page together, with colors from the brand                |
| `design/kit/check.mjs`                       | The check in the browser and the preview images                   |
| `scripts/dev/wireframe.mjs`                  | The command                                                       |

## A flow file

```js
export const title = "Reset the import";
export const status = "proposed"; // or "built"

export function render(kit) {
  return [
    kit.section(
      "1. Ask first",
      "Nothing is deleted before the second tap.",
      kit.row(
        kit.phone(
          { note: "Delete is red, and Cancel is below it.", title: "Confirm" },
          kit.topBar({ hasBack: true, title: "Import" }),
          kit.modal(
            { icon: "Trash", title: "Delete the import?" },
            kit.buttonStack(
              { align: "center" },
              { icon: "Trash", label: "Delete", tone: "danger" },
              { label: "Cancel" },
            ),
          ),
        ),
      ),
    ),
  ];
}

// Optional: styles for parts that only this board has. Start the class with the board name.
export const styles = "";
```

## The pieces

| Group      | Pieces                                                                                                                     |
| ---------- | -------------------------------------------------------------------------------------------------------------------------- |
| The board  | `section`, `row`, `label`, `strip`, `bullets`                                                                              |
| Screens    | `phone`, `desktop`                                                                                                         |
| Sign-in    | `brandPanel`, `sheet`, `split`, `glassArt`, `connectArt`, `logo`                                                           |
| App pages  | `topBar`, `content`, `card`, `listRow`, `tile`, `avatars`, `searchButton`, `modal`, `toast`                                |
| Form parts | `heading`, `button`, `buttonStack`, `field`, `search`, `option`, `notice`, `checklist`, `finePrint`, `spinner`, `keyboard` |
| Real parts | `image("person-facts/map-phone.png", "Map of London")`: a capture of the app, from `design/flows/`                         |
| Icons      | `icon("Mail")`: any Tabler icon, without the word `Icon`                                                                   |

`phone` options: `isFit` for a detail without the phone height, `isScrollable` when content below the edge is intended, `width: 320` for the smallest phone. Put `wf-hide-narrow` on a part that a narrow board can drop.

## Traps

- **Do not draw what the app can render.** Capture a map or another canvas from the sample account and show it with `image`. The command copies the file beside the page and puts the font in the page, because Orca blocks the font server for a page with local images.
- **The chat theme leaks in.** A `.dark .button` rule also matches a light screen when the chat is dark. The kit uses `data-theme` on the screen, and the check compares both.
- **Icons in centered buttons do not line up.** Each button centers its own text. `buttonStack({ align: "center" })` shares the columns. Its column gap must stay 0, or the group moves off center.
- **A badge does not fit at 320px.** Pass `isBadgeBelow`.
- **Outline icons look empty when large.** Use a filled icon or a drawing from `glassArt`.
- **A page name is used once.** The chat keeps the page, so each run writes a new file name.
- **The font needs a connection.** Without Lexend the widths are wrong, and the check says so.
