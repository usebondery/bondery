# Page screenshots — `pnpm run shots`

Read this before you take a screenshot of the webapp, for a review, a proposal or a chat. Do not write a one-off Playwright script for it. Add a missing option to `apps/webapp/e2e/page-shots.ts` instead.

```bash
pnpm run shots -- people settings/connections --theme light,dark
```

The command prints one line per shot, then two paths:

1. `sheet.png` holds all shots in one image. Read that file to check the result. It costs less than one read per shot.
2. The `::orca-visual{…}` line shows the shots in an Orca chat. Put it on its own line in the reply.

Outside an Orca chat (`ORCA_CHAT_SCRATCH_DIR` is not set), the files go to `.temp/shots/`.

## Before the first run

Start the stack: `pnpm run start:mailpit` and `pnpm run dev:webapp-api`. The command stops with these instructions when a part is down.

The script signs in as `page-shots@example.test` through Mailpit and imports the Bondery sample export once. The session stays in `apps/webapp/e2e/.auth/page-shots.json`. It never opens the account of a person, so the shots show no private contacts. Keep it that way.

## Pages

| Write                  | Page                                       |
| ---------------------- | ------------------------------------------ |
| `people`               | `/app/people`                              |
| `settings/connections` | `/app/settings/connections`                |
| `person/first`         | The first person of the sample account     |
| `group/first`          | The first group of the sample account      |
| `login --signed-out`   | `/login`, without a session                |
| `/dev/store-shots`     | A path with a leading slash stays as it is |

## Options

| Option            | Value                                                                             | Default         |
| ----------------- | --------------------------------------------------------------------------------- | --------------- |
| `--size`          | `phone` (390), `narrow` (320), `tablet` (820), `desktop` (1280), or `412x915`     | `phone,desktop` |
| `--theme`         | `light`, `dark`                                                                   | `light`         |
| `--device`        | `iphone`, `android`. The browser says it is that phone, for a page that asks      | a computer      |
| `--full`          | Captures the whole page. Leave it out for a dialog or a drawer                    | off             |
| `--lang`          | A UI locale such as `de`. The account returns to English after the run            | `en`            |
| `--notifications` | Keeps toasts and progress cards in the picture. Add a `wait:` step for their text | off             |
| `--do`            | A step before the capture. Repeat it for more steps                               | none            |
| `--signed-out`    | Opens public pages                                                                | off             |
| `--title`         | Title of the chat page                                                            | the paths       |

Steps run in order, in every shot:

```bash
pnpm run shots -- groups --size phone --do "click:Add group" --do "fill:Name=Family"
```

`click:` and `hover:` take the exact accessible name of a visible control. `fill:` takes a field label, an equals sign and the text. `press:` takes a key such as `Escape`. `type:` types its text in the field that has the focus, for a label that several fields share. `wait:` takes a text that must appear.

## What it reports

- `ok`: the page loaded, React is attached, and no skeleton is left.
- `!!`: a page error, an HTTP error, or a page that is wider than the screen. Look at it, also when the picture is fine.
- `FAILED`: a step or the page did not finish. The picture shows the state at that moment, and the command exits with 1.

## Limits

- Steps change the sample account. Do not save or delete in a step unless the shot needs it.
- The account has no API keys, passkeys or connected devices, so those lists are empty.
- One run makes at most 32 shots, the limit of a chat page.
- It covers the webapp. The hero image and the store images have their own generators (`hero-shot`, `store-shots`).
- On Windows, a file search through `apps/api/src` or `packages/*/src` can restart the dev API, because reading a watched file counts as a change. Do not search while a run is active.

## Checklist

- [ ] You read `sheet.png` and looked at each `!!` line before you showed the shots
- [ ] The chat reply has the `::orca-visual` line of the last run, on its own line
- [ ] A new option has a unit test in `page-shots-options.test.mjs` and a row in this file
