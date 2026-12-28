/**
 * Regression tests for biome/plugins/use-command-registry.grit.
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

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const pluginPath = join(repoRoot, "biome", "plugins", "use-command-registry.grit");
const biomeBin = createRequire(join(repoRoot, "package.json")).resolve("@biomejs/biome/bin/biome");
const COMMANDS_MODULE_RE = /apps\/webapp\/src\/lib\/commands/u;

/** Each case: [relative path, source, expected diagnostic count]. */
const CASES = [
  [
    "apps/webapp/src/app/(app)/home/HomeClient.tsx",
    'import { useHotkeys } from "@mantine/hooks";\nuseHotkeys([]);\n',
    1,
  ],
  [
    "apps/webapp/src/app/page.tsx",
    'import { useDisclosure, useHotkeys } from "@mantine/hooks";\nuseHotkeys([]);\n',
    1,
  ],
  [
    "apps/webapp/src/lib/commands/CommandHotkeys.tsx",
    'import { useHotkeys } from "@mantine/hooks";\nuseHotkeys([]);\n',
    0,
  ],
  [
    "apps/webapp/src/components/shell/AppShellWrapper.tsx",
    'import { useHotkeys } from "@mantine/hooks";\nuseHotkeys([]);\n',
    0,
  ],
  ["apps/api/src/server.ts", 'import { useHotkeys } from "@mantine/hooks";\n', 0],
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
    assert.match(diagnostic.message, COMMANDS_MODULE_RE, "plugin failed to run");
    const file = diagnostic.location.path.replaceAll("\\", "/");
    counts.set(file, (counts.get(file) ?? 0) + 1);
  }
  return { counts, projectDir };
}

let mainProject;
const mainCounts = new Map();

before(() => {
  const main = lintCases("biome-use-command-registry-", CASES);
  mainProject = main.projectDir;
  for (const [path, count] of main.counts) {
    mainCounts.set(path, count);
  }
});

after(() => {
  if (mainProject) {
    rmSync(mainProject, { force: true, recursive: true });
  }
});

describe("use-command-registry Biome plugin", () => {
  for (const [path, , expected] of CASES) {
    it(`reports ${expected} in ${path}`, () => {
      assert.equal(mainCounts.get(path) ?? 0, expected);
    });
  }
});
