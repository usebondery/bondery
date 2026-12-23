/**
 * Regression tests for biome/plugins/use-package-hash-imports.grit.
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

const HASH_PATH_RE = /`#` path/u;

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const pluginPath = join(repoRoot, "biome", "plugins", "use-package-hash-imports.grit");
const biomeBin = createRequire(join(repoRoot, "package.json")).resolve("@biomejs/biome/bin/biome");

/** Each case: [relative path, source, expected diagnostic count]. */
const CASES = [
  ["packages/helpers/src/named.ts", 'import { a } from "./a.js";\nexport { a };', 1],
  ["packages/helpers/src/parent.ts", 'import { b } from "../b.js";\nexport { b };', 1],
  ["packages/helpers/src/type-only.ts", 'import type { C } from "./c.js";\nexport type { C };', 1],
  ["packages/schemas/src/side-effect.ts", 'import "./register.js";', 1],
  ["packages/schemas/src/reexport.ts", 'export { d } from "./d.js";', 1],
  ["packages/schemas/src/type-reexport.ts", 'export type { G } from "./g.js";', 1],
  ["packages/schemas/src/star.ts", 'export * from "./e.js";', 1],
  ["packages/emails/src/lazy.ts", 'export const load = () => import("./f.js");', 1],
  ["packages/mantine-next/src/Button/index.tsx", 'export { Button } from "./Button.js";', 1],
  ["packages/db/src/client.ts", 'export * from "./generated/prisma/client.js";', 1],
  ["packages/helpers/src/hash.ts", 'import { a } from "#a.js";\nexport { a };', 0],
  ["packages/helpers/src/external.ts", 'import { z } from "zod";\nexport { z };', 0],
  [
    "packages/translations/src/manifest.ts",
    'import manifest from "../manifest.json" with { type: "json" };\nexport { manifest };',
    0,
  ],
  [
    "packages/translations/src/generated/resources.ts",
    'import r0 from "../locales/en/a.json" with { type: "json" };\nimport { s } from "./stamp.js";\nexport { r0, s };',
    0,
  ],
  ["packages/db/src/generated/prisma/client.ts", 'export * from "./models.js";', 0],
  ["packages/helpers/scripts/tool.ts", 'import { a } from "./a.js";\nexport { a };', 0],
  ["apps/webapp/src/page.ts", 'import { a } from "./a.js";\nexport { a };', 0],
];

let projectDir;
const counts = new Map();

before(() => {
  projectDir = mkdtempSync(join(tmpdir(), "biome-package-hash-imports-"));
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
    assert.match(diagnostic.message, HASH_PATH_RE, "plugin failed to run");
    const file = diagnostic.location.path.replaceAll("\\", "/");
    counts.set(file, (counts.get(file) ?? 0) + 1);
  }
});

after(() => {
  if (projectDir) {
    rmSync(projectDir, { force: true, recursive: true });
  }
});

describe("use-package-hash-imports Biome plugin", () => {
  for (const [path, , expected] of CASES) {
    it(`reports ${expected} in ${path}`, () => {
      assert.equal(counts.get(path) ?? 0, expected);
    });
  }
});
