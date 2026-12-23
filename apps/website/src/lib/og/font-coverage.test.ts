import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { OG_DEFAULT_TAGLINE, OG_FONT_FAMILIES } from "@bondery/branding/og/constants";
import { OG_FONT_FILES } from "@bondery/branding/og/fonts";
import { truncateOgTitle } from "@bondery/branding/og/truncate";
import { API_ERROR_CODES } from "@bondery/schemas/errors";
import { SUPPORTED_LOCALES } from "@bondery/schemas/locale";
import blog from "@bondery/translations/locales/en/platform/website/WebsiteBlog.json" with {
  type: "json",
};
import docs from "@bondery/translations/locales/en/platform/website/WebsiteDocs.json" with {
  type: "json",
};
import legal from "@bondery/translations/locales/en/platform/website/WebsiteLegal.json" with {
  type: "json",
};
import { allPostMeta } from "../../../content/blog/metadata.js";
import { getBlogCategoryTitle } from "../blog/categories.js";
import { formatText } from "../i18n/message.js";
import { OG_SUBTYPES } from "./subtypes.js";
import { readWoff2Codepoints } from "./woff2-cmap.js";

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), "../../../../..");
const DOCS_DIR = join(REPO_ROOT, "docs");
const LANDING_DIR = join(REPO_ROOT, "packages/translations/src/locales");
const FRONTMATTER_RE = /^---\r?\n(?<block>[\s\S]*?)\r?\n---/u;
const TITLE_LINE_RE = /^title:\s*(?<value>.+?)\s*$/mu;
const QUOTED_RE = /^(?<quote>["'])(?<text>[\s\S]*)\k<quote>$/u;
const WHITESPACE_RE = /\s/u;
const NOT_WOFF2_RE = /Not a WOFF2 file/u;
const MISSING_HAN_RE = /"漢" \(U\+6F22\)/u;

type OgString = { readonly source: string; readonly text: string };

/** Every `*.mdx` and `meta.json` under `directory`, skipping the generated API reference. */
function listDocsFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      return entry.name === "_generated" ? [] : listDocsFiles(path);
    }
    return entry.name.endsWith(".mdx") || entry.name === "meta.json" ? [path] : [];
  });
}

/** Docs page titles from frontmatter and folder titles from `meta.json`: what the docs cards print. */
function docsTitles(): OgString[] {
  const titles: OgString[] = [];
  for (const path of listDocsFiles(DOCS_DIR)) {
    const source = path.slice(DOCS_DIR.length + 1);
    const content = readFileSync(path, "utf8");
    let raw: string | undefined;
    if (path.endsWith("meta.json")) {
      const parsed: unknown = JSON.parse(content);
      raw =
        typeof parsed === "object" && parsed !== null && "title" in parsed
          ? String(parsed.title)
          : undefined;
    } else {
      const block = content.match(FRONTMATTER_RE)?.groups?.["block"] ?? "";
      raw = block.match(TITLE_LINE_RE)?.groups?.["value"];
    }
    if (raw) {
      titles.push({ source, text: raw.replace(QUOTED_RE, "$<text>") });
    }
  }
  return titles;
}

/** Per-locale strings an OG image prints: the home headline and the contact title. */
function localizedStrings(): OgString[] {
  return SUPPORTED_LOCALES.flatMap((locale) => {
    const catalog: unknown = JSON.parse(
      readFileSync(join(LANDING_DIR, locale, "platform/website/WebsiteLanding.json"), "utf8"),
    );
    const landing = catalog as { Hero: { Title: string }; Meta: { ContactTitle: string } };
    return [
      { source: `${locale} WebsiteLanding.Hero.Title`, text: landing.Hero.Title },
      { source: `${locale} WebsiteLanding.Meta.ContactTitle`, text: landing.Meta.ContactTitle },
    ];
  });
}

/** English strings the images print on every locale and on the English-only pages. */
function englishStrings(): OgString[] {
  return [
    { source: "OG_DEFAULT_TAGLINE", text: OG_DEFAULT_TAGLINE },
    { source: "OG_SUBTYPES.blog", text: OG_SUBTYPES.blog },
    { source: "OG_SUBTYPES.docs", text: OG_SUBTYPES.docs },
    { source: "WebsiteLegal.Documents.Privacy.Title", text: legal.Documents.Privacy.Title },
    { source: "WebsiteLegal.Documents.Security.Title", text: legal.Documents.Security.Title },
    { source: "WebsiteLegal.Documents.Terms.Title", text: legal.Documents.Terms.Title },
    { source: "WebsiteDocs.Og.DefaultTitle", text: docs.Og.DefaultTitle },
    { source: "WebsiteBlog.Title", text: blog.Title },
    ...["all", "updates", "tech", "bonds"].map((category) => ({
      source: `blog category ${category}`,
      text: getBlogCategoryTitle(category),
    })),
    ...allPostMeta.map((meta) => ({ source: `blog post ${meta.slug}`, text: meta.title })),
    ...API_ERROR_CODES.map((code) => ({
      source: `API error ${code}`,
      text: formatText(docs.Og.ApiErrorTitle, { code }),
    })),
    ...docsTitles(),
  ];
}

/** Code points of a string a glyph must exist for. Whitespace draws no glyph. */
function printedCodePoints(text: string): number[] {
  return Array.from(truncateOgTitle(text))
    .filter((char) => !WHITESPACE_RE.test(char))
    .map((char) => char.codePointAt(0) ?? 0);
}

const bundled = new Set<number>();
for (const file of OG_FONT_FILES) {
  for (const codePoint of readWoff2Codepoints(readFileSync(fileURLToPath(file.url)))) {
    bundled.add(codePoint);
  }
}

/** One line per character of `strings` that no bundled font maps to a glyph. */
function findMissingGlyphs(strings: readonly OgString[]): string[] {
  const missing: string[] = [];
  for (const { source, text } of strings) {
    for (const codePoint of new Set(printedCodePoints(text))) {
      if (!bundled.has(codePoint)) {
        const hex = codePoint.toString(16).toUpperCase().padStart(4, "0");
        missing.push(`${source}: "${String.fromCodePoint(codePoint)}" (U+${hex}) in "${text}"`);
      }
    }
  }
  return missing;
}

describe("og image fonts", () => {
  it("bundles one file per family of the font stack, in the same order", () => {
    assert.deepEqual(
      OG_FONT_FILES.map((file) => file.name),
      [...OG_FONT_FAMILIES],
    );
  });

  it("reads the code points of each bundled font", () => {
    const [lexend, onest, notoGreek] = OG_FONT_FILES.map((file) =>
      readWoff2Codepoints(readFileSync(fileURLToPath(file.url))),
    );

    assert.equal(lexend?.has("Ž".codePointAt(0) ?? 0), true, "Lexend has Latin Extended");
    assert.equal(lexend?.has("Ж".codePointAt(0) ?? 0), false, "Lexend has no Cyrillic");
    assert.equal(onest?.has("Ж".codePointAt(0) ?? 0), true, "Onest has Cyrillic");
    assert.equal(notoGreek?.has("Ω".codePointAt(0) ?? 0), true, "Noto Sans has Greek");
    assert.equal(
      notoGreek?.has("Ж".codePointAt(0) ?? 0),
      false,
      "the Greek subset has no Cyrillic",
    );
  });

  it("rejects bytes that are not WOFF2", () => {
    assert.throws(() => readWoff2Codepoints(new Uint8Array(64)), NOT_WOFF2_RE);
  });

  it("has a glyph for every character of every OG string in every locale", () => {
    const strings = [...localizedStrings(), ...englishStrings()];
    const missing = findMissingGlyphs(strings);

    assert.ok(strings.length > 100, "the check reads the catalogs, the blog and the docs");
    assert.deepEqual(
      missing,
      [],
      `These characters are in no bundled font, so an image prints an empty box. Add a font that has them to packages/branding/src/assets/fonts and src/og/fonts.ts.\n${missing.join("\n")}`,
    );
  });

  it("reports a character that no bundled font has", () => {
    const missing = findMissingGlyphs([{ source: "probe", text: "Контакт 漢 Επικοινωνία" }]);

    assert.equal(missing.length, 1);
    assert.match(missing[0] ?? "", MISSING_HAN_RE);
  });

  it("covers every supported locale, so a new locale cannot skip the check", () => {
    const covered = new Set(localizedStrings().map(({ source }) => source.split(" ")[0]));

    assert.deepEqual(
      [...covered].sort((a, b) => String(a).localeCompare(String(b))),
      [...SUPPORTED_LOCALES].sort((a, b) => a.localeCompare(b)),
    );
  });
});
