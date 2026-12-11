/**
 * Regression tests for biome/plugins/use-local-calendar-date.grit.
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

const FORMAT_LOCAL_RE = /formatLocalCalendarDate/u;

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const pluginPath = join(repoRoot, "biome", "plugins", "use-local-calendar-date.grit");
const biomeBin = createRequire(join(repoRoot, "package.json")).resolve("@biomejs/biome/bin/biome");

/** Each case: [relative path, source, expected diagnostic count]. */
const CASES = [
  [
    "apps/webapp/src/utc-slice.ts",
    "export const day = (d: Date) => d.toISOString().slice(0, 10);",
    1,
  ],
  [
    "apps/webapp/src/utc-substring.ts",
    "export const day = (d: Date) => d.toISOString().substring(0, 10);",
    1,
  ],
  [
    "apps/webapp/src/utc-split.ts",
    'export const day = (d: Date) => d.toISOString().split("T")[0];',
    1,
  ],
  [
    "packages/mantine-next/src/utc-slice.ts",
    "export const day = (d: Date) => d.toISOString().slice(0, 10);",
    1,
  ],
  [
    "apps/webapp/src/picker.tsx",
    `declare function dateInputValueFormat(): string;
export function Field() {
  return <input valueFormat={dateInputValueFormat()} />;
}`,
    1,
  ],
  ["apps/api/src/utc-slice.ts", "export const day = (d: Date) => d.toISOString().slice(0, 10);", 0],
  [
    "packages/helpers/src/date/date-utils.ts",
    "export const day = (d: Date) => d.toISOString().slice(0, 10);",
    0,
  ],
  [
    "apps/webapp/src/helper.ts",
    `import { formatLocalCalendarDate } from "@bondery/helpers/date";
export const day = (d: Date) => formatLocalCalendarDate(d);`,
    0,
  ],
  ["apps/webapp/src/instant.ts", "export const instant = (d: Date) => d.toISOString();", 0],
  [
    "apps/webapp/src/picker-ok.tsx",
    `declare function formatUserDate(d: Date): string;
export function Field({ date }: { date: Date }) {
  return <input valueFormatter={() => formatUserDate(date)} />;
}`,
    0,
  ],
  [
    "apps/webapp/src/storage-format.tsx",
    'export function Field() { return <input valueFormat="YYYY-MM-DD" />; }',
    0,
  ],
];

let projectDir;
const counts = new Map();

before(() => {
  projectDir = mkdtempSync(join(tmpdir(), "biome-local-calendar-date-"));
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
  for (const [path, source] of CASES) {
    mkdirSync(dirname(join(projectDir, path)), { recursive: true });
    writeFileSync(join(projectDir, path), `${source}\n`);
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
    assert.match(diagnostic.message, FORMAT_LOCAL_RE, "plugin failed to run");
    const file = diagnostic.location.path.replaceAll("\\", "/");
    counts.set(file, (counts.get(file) ?? 0) + 1);
  }
});

after(() => {
  if (projectDir) {
    rmSync(projectDir, { force: true, recursive: true });
  }
});

describe("use-local-calendar-date Biome plugin", () => {
  for (const [path, , expected] of CASES) {
    it(`reports ${expected} in ${path}`, () => {
      assert.equal(counts.get(path) ?? 0, expected);
    });
  }
});
