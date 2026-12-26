/**
 * Fail when a check script matches HTML or XML tags with a regular expression.
 *
 * CodeQL flags those patterns (`js/bad-tag-filter`,
 * `js/incomplete-multi-character-sanitization`) because an end tag can carry
 * whitespace or junk (`</script\t\n bar>`), and a `>` inside a quoted attribute
 * ends a naive tag match early. Check scripts read live pages, so a missed
 * `<script>` or `<meta>` hides a CSP or social-image failure.
 *
 * Parse the document with Cheerio (`scripts/check/html-markup.mjs`). Do not
 * write a second tag matcher.
 *
 * Usage: node scripts/check/check-html-parser.mjs
 *        (pnpm run check:html-parser)
 */

import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { createCheck } from "./check-report.mjs";

const CHECK_DIR_NAME = "scripts/check";
const SCRIPT_FILE_RE = /\.mjs$/u;
const TEST_FILE_RE = /\.test\.mjs$/u;
const SELF_FILE = "check-html-parser.mjs";
const HTML_PARSER_REGEX_RE =
  /(?:^|[=(:,[\]!&|?{};])\s*\/(?:\\.|[^/\n])*(?:<(?:\\\/|\/)?(?:script|meta|loc|style|link|html|body|head)\b|<\[[^\]]*\]\^?)(?:\\.|[^/\n])*\/[gimsuy]*/gimu;
const PARSE_ATTRIBUTES_RE = /\bfunction parseAttributes\b/u;
const CHEERIO_IMPORT_RE = /from\s+["']cheerio["']/u;

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(__dirname, "../..");

/**
 * @typedef {object} SourceFile
 * @property {string} path Repository-relative path with `/` separators.
 * @property {string} text File contents.
 */

/**
 * @param {string} text
 * @returns {string[]}
 */
function htmlTagRegexes(text) {
  return [...text.matchAll(HTML_PARSER_REGEX_RE)].map((match) => match[0] ?? "");
}

/**
 * @param {SourceFile[]} files
 * @returns {string[]}
 */
function findHtmlParserViolations(files) {
  /** @type {string[]} */
  const violations = [];
  for (const file of files) {
    if (file.path.endsWith(`/${SELF_FILE}`) || file.path === SELF_FILE) {
      continue;
    }
    for (const literal of htmlTagRegexes(file.text)) {
      violations.push(
        `${file.path}: HTML tag regex ${literal}. Parse the document with Cheerio from \`scripts/check/html-markup.mjs\`.`,
      );
    }
    if (PARSE_ATTRIBUTES_RE.test(file.text)) {
      violations.push(
        `${file.path}: custom \`parseAttributes\` reads tags by hand. Read attributes from the Cheerio node instead.`,
      );
    }
    if (
      (file.path.endsWith("/html-markup.mjs") || file.path === "scripts/check/html-markup.mjs") &&
      !CHEERIO_IMPORT_RE.test(file.text)
    ) {
      violations.push(
        `${file.path}: this loader must import \`cheerio\`. Check scripts parse HTML and XML through that module.`,
      );
    }
  }
  return violations;
}

/**
 * @returns {SourceFile[]}
 */
function readCheckScripts() {
  const dir = join(repoRoot, "scripts/check");
  return readdirSync(dir)
    .filter(
      (name) =>
        SCRIPT_FILE_RE.test(name) && !TEST_FILE_RE.test(name) && !name.endsWith(".fixture.mjs"),
    )
    .map((name) => ({
      path: `${CHECK_DIR_NAME}/${name}`,
      text: readFileSync(join(dir, name), "utf8"),
    }));
}

function main() {
  const check = createCheck("html-parser");
  for (const violation of findHtmlParserViolations(readCheckScripts())) {
    check.add(violation);
  }
  check.ok("check scripts parse HTML with Cheerio");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}

export { findHtmlParserViolations, htmlTagRegexes };
