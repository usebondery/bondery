# Translate with DeepL

Use the DeepL API to translate catalog strings. Do not write translations from memory. A model that translates 26 locales by hand drifts: it mixes formal and informal "you", and it paraphrases.

## Setup

1. Run `pnpm run env:pull:dev`. It pulls `DEEPL_API_KEY` from the Infisical folder `/sveetya-developer-tools` (the folder that holds the Plane key) into `.agents/tools/deepl.env.local`. That file is gitignored.
2. Without Infisical, put your own key in `.agents/tools/deepl.env.local`, or set `DEEPL_API_KEY` in the shell. A key that ends in `:fx` is a DeepL API Free key.
3. `pnpm run env:pull:dev -- --list` prints the key names in that folder, never the values.
4. `pnpm run setup:worktree` runs the pull for a new worktree.

Never print, log, or commit the key.

## When the DeepL quota is used up

DeepL answers 456 and the tool stops. Do not wait for the next quota, and do not translate with an expensive model.

1. Use the cheapest model of the subscription you run on. Claude: a subagent with `model: haiku`. Another tool: its smallest model.
2. Give that model the English strings, where they appear, and what they mean. Tell it to read [locale-profiles.md](./locale-profiles.md) and [translation-quality.md](./translation-quality.md), and to reuse the words of the strings next to them in the catalog.
3. Let it write one JSON file in `.temp/`: `{ "de": { "SharedTitle": "Kontakt geteilt" } }`.
4. Run `pnpm run i18n:translate -- --file <catalog file> --apply .temp/<name>.json --dry-run`, then without `--dry-run`. The tool makes the same checks as for a DeepL answer and needs no key.
5. Read every line against the locale profile. A small model mixes up the form of address and the glossary more often than DeepL. Name the model in the pull request.

Use DeepL again when it answers. Privacy rules stay the same: English UI strings only.

## Translate

```bash
pnpm run i18n:translate -- \
  --file features/pages/SettingsPage.json \
  --keys Integration.BrowserExtensionTileTooltip,Integration.DesktopAppTileTooltip
```

- `--file` is the catalog file under `packages/translations/src/locales/<locale>/`.
- `--keys` are dotted paths in the English file. A path to an object takes every string below it.
- `--locales cs,de` limits the locales. The default is all 26 non-English locales.
- `--dry-run` prints the translations and writes nothing. Run it first.
- `--overwrite` replaces keys that a locale already has. Without it only missing keys are translated.
- `--overwrite-identical` replaces keys whose locale value still equals English, including a copy that only drops the final period, and mixed leftovers that still hold a long English run.
- `--overwrite-contaminated` replaces confirmed copies and neighbor-language markers: Bulgarian from Russian, Serbian from German, Croatian, or Polish, Croatian from Polish, Polish from Czech or Slovak, Slovenian from Slovak or Czech, Ukrainian from Russian, Slovak from Czech, Italian from Portuguese, Danish from Swedish, plus Serbian Cyrillic. Cyrillic Serbian is transliterated to Latin. Extra plural keys use the English `_other` sentence as the source.
- `--all-files` walks every catalog file. `--file` is then optional.
- `pnpm run i18n:translate -- --list-languages` shows the DeepL target languages.

Add the English strings to `en` first. The tool reads English and never edits it.

## What the tool does

- Sends only English catalog strings. Never send user data, names, emails, notes, or messages.
- Replaces `{name}` and `{{support}}` placeholders and kept names with tokens before the DeepL call, then restores them. HTML tags stay in the source text. The tool refuses to write a translation that loses a placeholder, a tag, `Bondery`, `GitHub`, `LinkedIn`, or another name from the do-not-translate list.
- Refuses a translation that still equals the English source, unless the value is on the keep-as-is list.
- Writes Serbian in Latin. DeepL `SR` has no Latin target, so the tool transliterates Cyrillic output.
- Sets the form of address that the locale profile requires (`prefer_less` for `tu`/`du`/`ty`, `prefer_more` for `vous`/`vy`/`вы`).
- After a write, runs Biome `--write` on those catalogs so key order matches the repo formatter.

## What the tool cannot do

DeepL can set formal or informal "you" only for DE, ES, FR, IT, NL, PL, PT, and RU. For the other 18 locales it picks a form itself, and it can mix both in one string.

The tool does not write those locales. It prints `NOT written` and the reason. Then do one of these:

- Translate those strings by hand, following [locale-profiles.md](./locale-profiles.md) and [translation-quality.md](./translation-quality.md).
- Run again with `--allow-unenforced-form`. Then read every string. Fix the form of address by hand. A locale uses one form.

Also check these by hand, because DeepL cannot:

- Glossary nouns in [locale-profiles.md](./locale-profiles.md). One noun per entity.
- Plural keys beyond `_one` and `_other` (`_few`, `_many`, `_two`). See [grammar.md](./grammar.md). The tool copies only the keys that English has.
- Length. Strings in French, Spanish, Portuguese, Polish, and Slovak run long.
- Brand names. DeepL can add a case ending to `Bondery` in languages with cases. The tool refuses a string that changes the name, but read the sentence.

## After the run

1. `git diff packages/translations` and read each line.
2. `pnpm run build -w @bondery/translations`.
3. `pnpm run check:changed`.

## Privacy

DeepL receives English UI strings only. They are product copy, not personal data. If a task needs DeepL to read user content, stop and ask. `bondery-legal` owns the subprocessor list.
