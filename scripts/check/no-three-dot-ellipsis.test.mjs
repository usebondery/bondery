/**
 * Regression tests for biome/plugins/no-three-dot-ellipsis.grit.
 *
 * Biome runs plugins only on files on disk (not on stdin), so each case is
 * written into a throwaway project in the OS temp directory with its own
 * biome.json that loads the plugin and nothing else.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const ELLIPSIS_RE = /U\+2026/u;

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const pluginPath = join(repoRoot, "biome", "plugins", "no-three-dot-ellipsis.grit");
const biomeBin = createRequire(join(repoRoot, "package.json")).resolve("@biomejs/biome/bin/biome");

/** Each case: [relative path, source, expected diagnostic count]. */
const CASES = [
  ["apps/api/src/main.ts", 'export const msg = "Starting the API server...";\n', 1],
  ["apps/webapp/src/label.ts", "export const msg = `Saving...`;\n", 1],
  [
    "apps/webapp/src/Loading.tsx",
    "export function Loading() { return <span>Loading...</span>; }\n",
    1,
  ],
  [
    "apps/webapp/src/Search.tsx",
    'export function Search() { return <input placeholder="Search..." />; }\n',
    1,
  ],
  ["apps/webapp/src/ok.ts", 'export const msg = "Saving…";\n', 0],
  [
    "apps/webapp/src/spread.ts",
    "export const copy = [...items];\nconst items: string[] = [];\n",
    0,
  ],
  ["apps/webapp/src/import.ts", 'import x from "./path/to/module";\nexport { x };\n', 0],
  ["apps/webapp/src/filter.ts", 'export const filter = "--filter=...[origin/main]";\n', 0],
  ["apps/webapp/src/catch-all.ts", 'export const route = "docs/[[...slug]]";\n', 0],
  ["apps/webapp/src/regex.ts", "export const re = /\\.{3}/;\n", 0],
  ["apps/webapp/src/four.ts", 'export const wait = "Wait....";\n', 0],
  [
    "apps/webapp/src/spread-in-string.ts",
    'export const example = "must take { ...pgConnectionConfig(url) }";\n',
    0,
  ],
  ["apps/api/src/main.test.ts", 'export const msg = "Starting...";\n', 0],
  ["apps/api/src/test/helper.ts", 'export const msg = "Starting...";\n', 0],
  ["scripts/check/foo.mjs", 'export const msg = "Checking...";\n', 0],
];

let projectDir;
const counts = new Map();

before(() => {
  projectDir = mkdtempSync(join(tmpdir(), "biome-three-dot-ellipsis-"));
  copyFileSync(pluginPath, join(projectDir, "rule.grit"));
  writeFileSync(
    join(projectDir, "biome.json"),
    JSON.stringify({
      formatter: { enabled: false },
      linter: { enabled: true, rules: { recommended: false } },
      plugins: ["./rule.grit"],
      root: true,
    }),
  );
  for (const [path, source] of CASES) {
    mkdirSync(dirname(join(projectDir, path)), { recursive: true });
    writeFileSync(join(projectDir, path), source.endsWith("\n") ? source : `${source}\n`);
  }

  const result = spawnSync(
    process.execPath,
    [biomeBin, "lint", "--reporter=json", "--max-diagnostics=none", "."],
    { cwd: projectDir, encoding: "utf8" },
  );
  const report = JSON.parse(result.stdout);
  for (const diagnostic of report.diagnostics) {
    if (diagnostic.category !== "plugin") {
      continue;
    }
    assert.match(diagnostic.message, ELLIPSIS_RE, "plugin failed to run");
    const file = diagnostic.location.path.replaceAll("\\", "/");
    counts.set(file, (counts.get(file) ?? 0) + 1);
  }
});

after(() => {
  if (projectDir) {
    rmSync(projectDir, { force: true, recursive: true });
  }
});

describe("no-three-dot-ellipsis Biome plugin", () => {
  for (const [path, , expected] of CASES) {
    it(`reports ${expected} in ${path}`, () => {
      assert.equal(counts.get(path) ?? 0, expected);
    });
  }
});
