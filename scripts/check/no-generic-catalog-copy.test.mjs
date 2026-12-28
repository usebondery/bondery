/**
 * Regression tests for biome/plugins/no-generic-catalog-copy.grit.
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

const SUCCESS_RE = /English catalog value/u;

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const pluginPath = join(repoRoot, "biome", "plugins", "no-generic-catalog-copy.grit");
const biomeBin = createRequire(join(repoRoot, "package.json")).resolve("@biomejs/biome/bin/biome");

/** Each case: [relative path, source, expected diagnostic count]. */
const CASES = [
  [
    "packages/translations/src/locales/en/common.json",
    '{ "successTitle": "Success", "savedTitle": "Saved", "errorTitle": "Couldn\'t complete that" }\n',
    1,
  ],
  ["packages/translations/src/locales/en/error.json", '{ "errorTitle": "Error" }\n', 1],
  [
    "packages/translations/src/locales/en/features/pages/PeoplePage.json",
    '{ "ok": "Contact removed successfully" }\n',
    1,
  ],
  [
    "packages/translations/src/locales/en/features/pages/GroupsPage.json",
    '{ "count": "{count} contact(s)" }\n',
    1,
  ],
  [
    "packages/translations/src/locales/en/features/pages/Ok.json",
    '{ "title": "Anna removed from Family" }\n',
    0,
  ],
  [
    "packages/translations/src/locales/en/features/pages/SettingsPage.json",
    '{ "DeleteSuccess": "Saved" }\n',
    1,
  ],
  [
    "packages/translations/src/locales/en/features/sections/ContactIdentityFields.json",
    '{ "SavedTitle": "Saved" }\n',
    0,
  ],
  [
    "packages/translations/src/locales/en/features/pages/Merge.json",
    '{ "ErrorTitle": "Couldn\'t complete that" }\n',
    1,
  ],
  ["packages/translations/src/locales/de/common.json", '{ "successTitle": "Success" }\n', 0],
  ["apps/webapp/package.json", '{ "description": "Success" }\n', 0],
];

let projectDir;
const counts = new Map();

before(() => {
  projectDir = mkdtempSync(join(tmpdir(), "biome-no-generic-catalog-copy-"));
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
    assert.match(diagnostic.message, SUCCESS_RE, "plugin failed to run");
    const file = diagnostic.location.path.replaceAll("\\", "/");
    counts.set(file, (counts.get(file) ?? 0) + 1);
  }
});

after(() => {
  if (projectDir) {
    rmSync(projectDir, { force: true, recursive: true });
  }
});

describe("no-generic-catalog-copy Biome plugin", () => {
  for (const [path, , expected] of CASES) {
    it(`reports ${expected} in ${path}`, () => {
      assert.equal(counts.get(path) ?? 0, expected);
    });
  }
});
