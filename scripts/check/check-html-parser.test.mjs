import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { findHtmlParserViolations } from "./check-html-parser.mjs";

const file = (text, path = "scripts/check/smoke-website.mjs") => ({ path, text });

describe("findHtmlParserViolations", () => {
  it("flags a script-tag regex of the kind CodeQL reports", () => {
    const text =
      "const SCRIPT_ELEMENT_RE = /(?<tag><script\\b(?<attributes>(?:[^>\"']|\"[^\"]*\"|'[^']*')*)>)(?<content>[\\s\\S]*?)<\\/script\\s*>/giu;";
    assert.equal(findHtmlParserViolations([file(text)]).length, 1);
  });

  it("flags a custom start-tag attribute parser", () => {
    const text = "function parseAttributes(attributes) { return attributes; }";
    assert.equal(findHtmlParserViolations([file(text)]).length, 1);
  });

  it("stays silent when the script loads Cheerio through html-markup", () => {
    const text = 'import { loadHtml } from "./html-markup.mjs";\nloadHtml("<p>x</p>");\n';
    assert.deepEqual(findHtmlParserViolations([file(text)]), []);
  });

  it("stays silent on an HTML fixture string and on a named capture group", () => {
    const text =
      'const html = `<meta name="twitter:card" content="summary_large_image"/>`;\nconst LLMS_LINK_RE = /\\]\\((?<url>https?:\\/\\/[^)\\s]+)\\)/gu;\n';
    assert.deepEqual(findHtmlParserViolations([file(text)]), []);
  });

  it("requires html-markup to import cheerio", () => {
    const text = "export function loadHtml(html) { return html; }\n";
    assert.equal(findHtmlParserViolations([file(text, "scripts/check/html-markup.mjs")]).length, 1);
  });

  it("holds for the real check scripts", () => {
    const smoke = readFileSync(
      fileURLToPath(new URL("./smoke-website.mjs", import.meta.url)),
      "utf8",
    );
    assert.deepEqual(
      findHtmlParserViolations([{ path: "scripts/check/smoke-website.mjs", text: smoke }]),
      [],
    );
  });
});
