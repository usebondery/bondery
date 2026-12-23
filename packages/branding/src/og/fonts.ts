import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import type { OG_FONT_FAMILIES } from "#og/constants.js";

/**
 * One font file for the OG renderer. The `name` is the CSS family that `OG_FONT_STACK` lists.
 * Each file is a variable font: one face serves every weight the cards use.
 */
type OgFontFile = {
  readonly name: (typeof OG_FONT_FAMILIES)[number];
  readonly url: URL;
};

/**
 * Bundled fonts, in fallback order. Takumi never reads system fonts and the renderer must not
 * download any, so the files ship with the package. The folder sits under `assets`, next to the
 * brand SVGs: the build copies it to `dist/assets/fonts`, and the same relative URL resolves
 * from `src/og` and from `dist/og`.
 *
 * Lexend is the brand font and covers the Latin locales. It has no Cyrillic and no Greek, so
 * Onest (close to Lexend in shape) serves bg, ru, sr and uk, and a Greek subset of Noto Sans
 * serves el. Takumi falls back per glyph along this list.
 */
const OG_FONT_FILES: readonly OgFontFile[] = [
  {
    name: "Lexend",
    url: new URL("../assets/fonts/Lexend.woff2", import.meta.url),
  },
  {
    name: "Onest",
    url: new URL("../assets/fonts/Onest-Cyrillic.woff2", import.meta.url),
  },
  {
    name: "Noto Sans",
    url: new URL("../assets/fonts/NotoSans-Greek.woff2", import.meta.url),
  },
];

type OgFont = {
  readonly data: Uint8Array;
  readonly name: string;
};

let fontsPromise: Promise<OgFont[]> | undefined;

/**
 * The bundled fonts as bytes for Takumi's `fonts` option. Read once per process, and from disk
 * only: a render makes no network request.
 */
function ogFonts(): Promise<OgFont[]> {
  fontsPromise ??= Promise.all(
    OG_FONT_FILES.map(async ({ name, url }) => ({
      data: await readFile(fileURLToPath(url)),
      name,
    })),
  );
  return fontsPromise;
}

export type { OgFont, OgFontFile };
export { OG_FONT_FILES, ogFonts };
