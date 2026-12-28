/**
 * Regression tests for biome/plugins/no-success-notification-undo.grit.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const UNDO_RE = /Undo is not available/u;

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const pluginPath = join(repoRoot, "biome", "plugins", "no-success-notification-undo.grit");
const biomeBin = createRequire(join(repoRoot, "package.json")).resolve("@biomejs/biome/bin/biome");

const CASES = [
  ["undo", `successNotificationTemplate({ reason: "undo", title: "Removed" })`, 1],
  [
    "elsewhere",
    `successNotificationTemplate({ reason: "elsewhere", action, title: "Anna added" })`,
    0,
  ],
];

function fixtureSource() {
  return `declare function successNotificationTemplate(props: unknown): unknown;
const action = { label: "View", onClick() {} };
export function Fixture() {
${CASES.map(([, expression]) => `  ${expression};`).join("\n")}
}
`;
}

let projectDir;
const counts = new Map();

before(() => {
  projectDir = mkdtempSync(join(tmpdir(), "biome-success-notification-undo-"));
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
  mkdirSync(join(projectDir, "src"), { recursive: true });
  writeFileSync(join(projectDir, "src", "fixture.ts"), fixtureSource());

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
    assert.match(diagnostic.message, UNDO_RE, "plugin failed to run");
    const { line } = diagnostic.location.start;
    counts.set(line, (counts.get(line) ?? 0) + 1);
  }
});

after(() => {
  if (projectDir) {
    rmSync(projectDir, { force: true, recursive: true });
  }
});

describe("no-success-notification-undo Biome plugin", () => {
  it("reports undo and stays silent on elsewhere", () => {
    assert.equal(
      [...counts.values()].reduce((sum, n) => sum + n, 0),
      1,
    );
  });
});
