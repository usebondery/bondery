---
name: bondery-wireframes
description: >
  Bondery wireframe boards — every screen of a flow side by side on one page, shown in the chat and
  saved in design/flows. Use when asked for a mockup, wireframe, sketch, visual proposal, design
  options, a before and after, a user flow or screen map, or to change, reuse or show an earlier board.
metadata:
  version: "1.1.0"
  namespace: bondery
---

# Bondery wireframes

A board shows all screens and states of a flow on one page, so a person can judge the flow without clicking through it.

## When to use

- The user asks for a mockup, wireframe, visual proposal or design options
- A flow has more than one screen or state, and the order or the states are open
- An earlier board changes, or the user wants to see it again

Use `pnpm run shots` for pages that exist. A board is for what does not exist yet.

## How it works

```bash
pnpm run wireframe -- --list          # the saved boards and their status
pnpm run wireframe -- login           # build and check one board, or several
```

1. Read the rules of the area in [`bondery-ux`](../bondery-ux/SKILL.md), then `--list`. Change an existing board before you write a new one.
2. List the cases: hosted and self-hosted, phone and computer, access level, no data, connected before, limits of the other app. Answer the questions in [references/cases.md](references/cases.md) before you draw.
3. Write `design/flows/<name>.mjs` with the pieces of the kit — see [references/kit.md](references/kit.md).
4. Run the command. It fails on cut-off content, a form behind the keyboard, a badge on a label, a board wider than the chat, and colors that change with the chat theme. Fix the cause, then run it again.
5. Open the preview images that it names and look at them. The check does not see an ugly layout.
6. Put the printed `::orca-visual` line in the reply, on its own line, outside a code block.
7. Commit the flow file. The generated page is not committed.

## Non-negotiables

- One source: `design/flows/<name>.mjs`. Do not write a one-off HTML mockup
- Colors, logo and icons come from our packages through the kit. Do not copy a color code from memory
- Use real sizes, such as 390px for a phone. The kit makes the screen smaller with `zoom`. Text that is too large for the screen gives false line breaks
- Set the theme on the screen with `theme: "dark"`. Never select an ancestor such as `.dark`: Orca puts that class on the page when the chat is dark
- Show the states, not only the normal case: first visit, coming back, loading, empty, failed, dark theme, keyboard open
- Show a case of its own when self-hosted, a device, an access level or a plan changes what the person sees or does. Do not draw only the hosted, signed-in, full-access case
- Draw a state only when the app can know it. Name the field or request that tells it, or say what is missing
- Draw the component that the app has, such as `NumberedSteps`. Search `packages/mantine-next/src` before you draw your own
- Use sample people such as Ada Lovelace and `ada@example.com`. Never use a real contact
- Write short notes that say why a screen looks that way. The heading of the screen says what it is
- Add a piece to the kit only when a second board needs it. Until then it lives in the `styles` of the flow

## After the user decides

1. Remove the options that lost. The board shows the decision.
2. Record a rule that outlives the board in `bondery-ux`, such as the fixed order of the login buttons.
3. When the flow is built, set `status` to `"built"`. From then on the app is the source, and `pnpm run shots` shows it.

## Pre-ship checklist

- [ ] `pnpm run wireframe -- <name>` passes
- [ ] The preview images were opened and look right
- [ ] Each question in [references/cases.md](references/cases.md) has an answer
- [ ] The board has the states that the flow can reach, in light and at least one in dark
- [ ] The reply has the `::orca-visual` line and names the open decisions
- [ ] The flow file is committed, with the correct `status`
