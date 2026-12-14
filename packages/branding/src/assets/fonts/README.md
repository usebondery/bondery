# OG image fonts

Takumi draws every Open Graph image from these files. It never reads system fonts and the
renderer must not fetch a font over the network. `src/og/fonts.ts` loads them in this order,
and Takumi falls back from one to the next for each glyph the earlier font lacks.

| File                   | Family    | Covers                                              | Source                                                                              |
| ---------------------- | --------- | --------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `Lexend.woff2`         | Lexend    | Latin, Latin Extended, Vietnamese (weights 100-900) | `ofl/lexend/Lexend[wght].ttf` in github.com/google/fonts, converted whole           |
| `Onest-Cyrillic.woff2` | Onest     | Cyrillic and Cyrillic Extended (bg, ru, sr, uk)     | `ofl/onest/Onest[wght].ttf`, subset to U+0400-052F and a few more blocks            |
| `NotoSans-Greek.woff2` | Noto Sans | Greek (el), weights 400-700                         | `ofl/notosans/NotoSans[wdth,wght].ttf`, `wdth` pinned to 100, subset to U+0370-03FF |

Each file is a variable font, so one file serves the weights 400, 500, 600 and 700.
Each family ships under the SIL Open Font License 1.1. The license text sits next to the font.

`pnpm --filter website run test:og-fonts` checks that the three files together hold every character the
website's OG image strings use in every supported locale. Why the fonts are bundled, and how the
fallback works: `docs/adr/0040-og-images.mdx`.

## Rebuild a subset

Use Python `fonttools` and `brotli` (a one-time tool, not a dependency of this repo):

```sh
python -m fontTools.varLib.instancer NotoSans[wdth,wght].ttf wdth=100 wght=400:700 -o NotoSans-pinned.ttf
python -m fontTools.subset NotoSans-pinned.ttf --unicodes="U+0370-03FF" --layout-features='*' --flavor=woff2 --output-file=NotoSans-Greek.woff2
python -m fontTools.subset Onest[wght].ttf --unicodes="U+0400-052F,U+1C80-1C8F,U+2DE0-2DFF,U+A640-A69F,U+2116,U+0301" --layout-features='*' --flavor=woff2 --output-file=Onest-Cyrillic.woff2
python -m fontTools.subset Lexend[wght].ttf --unicodes="*" --layout-features='*' --flavor=woff2 --output-file=Lexend.woff2
```

A new locale script needs a font here first. Add the file, list it in `src/og/fonts.ts`, and
extend the coverage test.
