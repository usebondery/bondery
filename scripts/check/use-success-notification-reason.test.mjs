/**
 * Regression tests for biome/plugins/use-success-notification-reason.grit.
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

const REASON_RE = /Pass reason to successNotificationTemplate/u;

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const pluginPath = join(repoRoot, "biome", "plugins", "use-success-notification-reason.grit");
const biomeBin = createRequire(join(repoRoot, "package.json")).resolve("@biomejs/biome/bin/biome");

const PRELUDE = `declare function successNotificationTemplate(props: unknown): unknown;
const action = { label: "View", onClick() {} };
`;

const CASES = [
  ["missing reason", `successNotificationTemplate({ title: "Anna added" })`, 1],
  [
    "elsewhere",
    `successNotificationTemplate({ reason: "elsewhere", action, title: "Anna added" })`,
    0,
  ],
  ["invisible", `successNotificationTemplate({ reason: "invisible", title: "Link copied" })`, 0],
  [
    "long-running",
    `successNotificationTemplate({ reason: "long-running", title: "Import finished" })`,
    0,
  ],
];

function fixtureSource() {
  const lines = CASES.map(([, expression]) => `  ${expression};`);
  return `${PRELUDE}
export function Fixture() {
${lines.join("\n")}
}
`;
}

let projectDir;
const counts = new Map();

before(() => {
  projectDir = mkdtempSync(join(tmpdir(), "biome-success-notification-reason-"));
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
    assert.match(diagnostic.message, REASON_RE, "plugin failed to run");
    const { line } = diagnostic.location.start;
    counts.set(line, (counts.get(line) ?? 0) + 1);
  }
});

after(() => {
  if (projectDir) {
    rmSync(projectDir, { force: true, recursive: true });
  }
});

describe("use-success-notification-reason Biome plugin", () => {
  const firstCaseLine = PRELUDE.split("\n").length + 2;
  for (const [index, [name, , expected]] of CASES.entries()) {
    it(`reports ${expected} for ${name}`, () => {
      assert.equal(counts.get(firstCaseLine + index) ?? 0, expected);
    });
  }
});
