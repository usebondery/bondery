/**
 * Regression tests for biome/plugins/no-html-tag-regex.grit.
 *
 * Biome runs plugins only on files on disk (not on stdin), so each case is
 * written into a throwaway project in the OS temp directory with its own
 * biome.json that loads the plugin and nothing else.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const CHEERIO_RE = /[Cc]heerio/u;

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const pluginPath = join(repoRoot, "biome", "plugins", "no-html-tag-regex.grit");
const biomeBin = createRequire(join(repoRoot, "package.json")).resolve("@biomejs/biome/bin/biome");

/** Each case: [relative path, source, expected diagnostic count]. */
const CASES = [
  [
    "scripts/check/smoke-website.mjs",
    "const SCRIPT_ELEMENT_RE = /(?<tag><script\\b(?<attributes>(?:[^>\"']|\"[^\"]*\"|'[^']*')*)>)(?<content>[\\s\\S]*?)<\\/script\\s*>/giu;",
    1,
  ],
  ["packages/helpers/src/text/strip.ts", "export const STRIP = /<[^>]*>/g;", 1],
  [
    "apps/website/scripts/lib/discord.ts",
    `const OG_IMAGE_TAG_RE = /<meta\\b[^>]*\\bproperty=["']og:image["'][^>]*>/iu;`,
    1,
  ],
  [
    "scripts/check/legacy-attrs.mjs",
    "export function parseAttributes(attributes) { return attributes; }",
    1,
  ],
  [
    "scripts/check/ok-markup.mjs",
    'import { loadHtml } from "./html-markup.mjs";\nloadHtml("<p>x</p>");',
    0,
  ],
  [
    "scripts/check/links.mjs",
    "const LLMS_LINK_RE = /\\]\\((?<url>https?:\\/\\/[^)\\s]+)\\)/gu;",
    0,
  ],
  [
    "scripts/check/fixture.mjs",
    'const html = `<meta name="twitter:card" content="summary_large_image"/>`;',
    0,
  ],
  [
    "apps/api/src/parse-attrs.ts",
    "export function parseAttributes(attributes: string) { return attributes; }",
    0,
  ],
  [
    "scripts/check/smoke-website.test.mjs",
    'const WRONG_NONCE_FAILURE_RE = /inline script has a nonce: <script nonce="other-nonce">/u;',
    0,
  ],
  ["packages/helpers/src/security/set-safe-html.ts", "const SCRIPT_RE = /<script/iu;", 1],
  // A capture group that shares its name with a tag is not a tag.
  ["scripts/pkg/named-group.mjs", "const CAMEL_RE = /(?<head>[a-z])(?<tail>[A-Z])/gu;", 0],
  ["scripts/pkg/back-reference.mjs", "const TWICE_RE = /(?<body>[a-z])\\k<body>/gu;", 0],
  ["scripts/pkg/tag-after-optional.mjs", "const OPTIONAL_RE = /x?<head>/u;", 1],
  ["scripts/pkg/tag-after-k.mjs", "const AFTER_K_RE = /k<body>/u;", 1],
  ["scripts/pkg/tag-in-named-group.mjs", "const IN_GROUP_RE = /(?<head><head>)/u;", 1],
  [
    "scripts/check/html-markup.mjs",
    readFileSync(join(repoRoot, "scripts/check/html-markup.mjs"), "utf8"),
    0,
  ],
];

const MISSING_CHEERIO_CASES = [
  ["scripts/check/html-markup.mjs", "export function loadHtml(html) { return html; }", 1],
];

/**
 * @param {string} prefix
 * @param {[string, string, number][]} cases
 */
function lintCases(prefix, cases) {
  const projectDir = mkdtempSync(join(tmpdir(), prefix));
  copyFileSync(pluginPath, join(projectDir, "rule.grit"));
  writeFileSync(
    join(projectDir, "biome.json"),
    JSON.stringify({
      formatter: { enabled: false },
      linter: { enabled: true },
      plugins: ["./rule.grit"],
      root: true,
    }),
  );
  for (const [path, source] of cases) {
    mkdirSync(dirname(join(projectDir, path)), { recursive: true });
    writeFileSync(join(projectDir, path), source.endsWith("\n") ? source : `${source}\n`);
  }

  const result = spawnSync(
    process.execPath,
    [biomeBin, "lint", "--reporter=json", "--max-diagnostics=none", "."],
    { cwd: projectDir, encoding: "utf8" },
  );
  const counts = new Map();
  const report = JSON.parse(result.stdout);
  for (const diagnostic of report.diagnostics) {
    if (diagnostic.category !== "plugin") {
      continue;
    }
    assert.match(diagnostic.message, CHEERIO_RE, "plugin failed to run");
    const file = diagnostic.location.path.replaceAll("\\", "/");
    counts.set(file, (counts.get(file) ?? 0) + 1);
  }
  return { counts, projectDir };
}

let mainProject;
let missingProject;
const mainCounts = new Map();
const missingCounts = new Map();

before(() => {
  const main = lintCases("biome-html-tag-regex-", CASES);
  mainProject = main.projectDir;
  for (const [path, count] of main.counts) {
    mainCounts.set(path, count);
  }
  const missing = lintCases("biome-html-tag-regex-missing-", MISSING_CHEERIO_CASES);
  missingProject = missing.projectDir;
  for (const [path, count] of missing.counts) {
    missingCounts.set(path, count);
  }
});

after(() => {
  if (mainProject) {
    rmSync(mainProject, { force: true, recursive: true });
  }
  if (missingProject) {
    rmSync(missingProject, { force: true, recursive: true });
  }
});

describe("no-html-tag-regex Biome plugin", () => {
  for (const [path, , expected] of CASES) {
    it(`reports ${expected} in ${path}`, () => {
      assert.equal(mainCounts.get(path) ?? 0, expected);
    });
  }

  it("requires html-markup to import cheerio", () => {
    assert.equal(missingCounts.get("scripts/check/html-markup.mjs") ?? 0, 1);
  });
});
