/**
 * Regression tests for biome/plugins/no-unescaped-regexp-interpolation.grit and
 * biome/plugins/no-stateful-regex-constant.grit.
 *
 * Biome runs plugins only on files on disk (not on stdin), so each case is
 * written into a throwaway project in the OS temp directory with its own
 * biome.json that loads the two plugins and nothing else.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const biomeBin = createRequire(join(repoRoot, "package.json")).resolve("@biomejs/biome/bin/biome");
const PLUGINS = ["no-unescaped-regexp-interpolation.grit", "no-stateful-regex-constant.grit"];

const ESCAPE = "Escape the value";
const STATE = "Remove the `g` or `y` flag";

/** Each case: [name, source, start of the expected message]. */
const REPORTED = [
  ["a template value", `new RegExp(\`^\${key}=\`, 'mu');`, ESCAPE],
  ["a bare value", "new RegExp(key);", ESCAPE],
  ["a concatenated value", "new RegExp('^' + key, 'u');", ESCAPE],
  ["a String.raw value", `new RegExp(String.raw\`^\${key}\\s\`, 'u');`, ESCAPE],
  ["a hand-written escape", "new RegExp(key.replace(/[.]/gu, '\\\\$&'), 'u');", ESCAPE],
  ["one unescaped value of two", `new RegExp(\`\${escapeRegExp(a)}\${b}\`, 'u');`, ESCAPE],
  ["an unescaped value before .source", `use(new RegExp(\`\${key}\`, 'u').source);`, ESCAPE],
  ["a class field", "class A { f() { return new RegExp(this.pattern, 'u'); } }", ESCAPE],
  ["RegExp without new", "RegExp(key, 'u');", ESCAPE],
  ["test on a g constant", "const A = /a/gu;\nexport const f = (s) => A.test(s);", STATE],
  ["exec on a y constant", "const A = /a/y;\nexport const f = (s) => A.exec(s);", STATE],
  [
    "test on an exported g constant",
    "export const A = /a/gu;\nexport const f = (s) => A.test(s);",
    STATE,
  ],
  [
    "test on a typed g constant",
    "const A: RegExp = /a/gu;\nexport const f = (s) => A.test(s);",
    STATE,
  ],
  [
    "test on a constructed g constant",
    "const A = new RegExp(B, 'gu');\nexport const f = (s) => A.test(s);",
    STATE,
  ],
];

/** Each case: [name, source]. */
const ALLOWED = [
  ["RegExp.escape", `new RegExp(\`^\${RegExp.escape(key)}=\`, 'mu');`],
  ["escapeRegExp", `new RegExp(\`^\${escapeRegExp(item.key)}=\`, 'mu');`],
  ["the source of a regex", `new RegExp(\`\${A_RE.source}|\${other.source}\`, 'u');`],
  ["constants", `new RegExp(\`\${CODE}x{\${MAX - 1}}(\${METHODS.join('|')})\`, 'u');`],
  ["a constant in String.raw", `new RegExp(String.raw\`:\${API_PORT}\\s\`, 'u');`],
  ["code points", `new RegExp(\`[\${chr(0x0)}-\${chr(0x8)}]\`, 'u');`],
  ["matchAll on a g constant", "const A = /a/gu;\nexport const f = (s) => s.matchAll(A);"],
  [
    "test on another constant",
    "const A = /a/gu;\nconst B = /b/u;\nexport const f = (s) => B.test(s.replace(A, ''));",
  ],
  ["a pattern that holds /g", "const A = /a\\/g/u;\nexport const f = (s) => A.test(s);"],
  ["a g regex inside the function", "export function f(s) { const a = /a/gu; return a.exec(s); }"],
  ["a variable flags argument", "new RegExp(escapeRegExp(key), flags);"],
];

const SOURCES = [...REPORTED, ...ALLOWED].map(([, source]) => source);

let projectDir;
const messages = new Map();

before(() => {
  projectDir = mkdtempSync(join(tmpdir(), "biome-regex-plugins-"));
  for (const plugin of PLUGINS) {
    copyFileSync(join(repoRoot, "biome", "plugins", plugin), join(projectDir, plugin));
  }
  writeFileSync(
    join(projectDir, "biome.json"),
    JSON.stringify({
      formatter: { enabled: false },
      linter: { enabled: true, rules: { preset: "none" } },
      plugins: PLUGINS.map((plugin) => `./${plugin}`),
      root: true,
    }),
  );
  for (const source of SOURCES) {
    writeFileSync(join(projectDir, fileOf(source)), `${source}\n`);
  }
  const result = spawnSync(
    process.execPath,
    [biomeBin, "lint", "--reporter=json", "--max-diagnostics=none", "."],
    { cwd: projectDir, encoding: "utf8" },
  );
  for (const diagnostic of JSON.parse(result.stdout).diagnostics) {
    const file = diagnostic.location.path.replaceAll("\\", "/");
    messages.set(file, [...(messages.get(file) ?? []), diagnostic.message]);
  }
});

after(() => {
  if (projectDir) {
    rmSync(projectDir, { force: true, recursive: true });
  }
});

/**
 * @param {string} source
 * @returns {string}
 */
function fileOf(source) {
  return `case-${SOURCES.indexOf(source)}.ts`;
}

describe("regex Biome plugins", () => {
  for (const [name, source, expected] of REPORTED) {
    it(`reports ${name}`, () => {
      const found = messages.get(fileOf(source)) ?? [];
      assert.equal(found.length, 1, found.join("\n"));
      assert.ok(found[0].startsWith(expected), found[0]);
    });
  }

  for (const [name, source] of ALLOWED) {
    it(`allows ${name}`, () => {
      assert.deepEqual(messages.get(fileOf(source)) ?? [], []);
    });
  }
});
