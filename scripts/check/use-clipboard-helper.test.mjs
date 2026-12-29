/**
 * Regression tests for biome/plugins/use-clipboard-helper.grit.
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

const CLIPBOARD_RE = /CopyButton.*copyWithNotification.*writeToClipboard/u;

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const pluginPath = join(repoRoot, "biome", "plugins", "use-clipboard-helper.grit");
const biomeBin = createRequire(join(repoRoot, "package.json")).resolve("@biomejs/biome/bin/biome");

/** Each case: [relative path, source, expected diagnostic count]. */
const CASES = [
  // The three shapes that hid a failed copy before the shared helper existed.
  [
    "apps/webapp/src/detached.ts",
    "export function copy(text) { detachPromise(navigator.clipboard.writeText(text)); }",
    1,
  ],
  [
    "apps/website/src/then-chain.ts",
    "export function copy(url) { navigator.clipboard.writeText(url).then(() => setCopied(true)); }",
    1,
  ],
  [
    "apps/webapp/src/mantine-hook.ts",
    `import { useClipboard } from "@mantine/hooks";\nexport const hook = useClipboard;`,
    1,
  ],
  [
    "apps/webapp/src/mantine-hook-multiline.ts",
    `import {\n  useClipboard,\n  useOs,\n} from "@mantine/hooks";\nexport const hooks = [useClipboard, useOs];`,
    1,
  ],
  [
    "apps/webapp/src/mantine-copy-button.ts",
    `import { CopyButton } from "@mantine/core";\nexport const Button = CopyButton;`,
    1,
  ],
  [
    "apps/webapp/src/window-navigator.ts",
    "export const copy = (text) => window.navigator.clipboard.writeText(text);",
    1,
  ],
  [
    "apps/webapp/src/optional-chain.ts",
    "export const copy = (text) => navigator.clipboard?.writeText(text);",
    1,
  ],
  [
    "apps/webapp/src/write-items.ts",
    "export const copy = (items) => navigator.clipboard.write(items);",
    1,
  ],
  [
    "packages/mantine-next/src/CodeBlock/CodeBlock.ts",
    "export const copy = (text) => navigator.clipboard.writeText(text);",
    1,
  ],
  [
    "packages/mantine-next/src/CopyButton/writeToClipboard.ts",
    "export async function writeToClipboard(text) { await navigator.clipboard.writeText(text); }",
    0,
  ],
  [
    "apps/webapp/src/shared-button.ts",
    `import { CopyButton } from "@bondery/mantine-next";\nexport const Button = CopyButton;`,
    0,
  ],
  [
    "apps/webapp/src/shared-write.ts",
    `import { writeToClipboard } from "@bondery/mantine-next";\nexport const copy = writeToClipboard;`,
    0,
  ],
  ["apps/webapp/src/read.ts", "export const paste = () => navigator.clipboard.readText();", 0],
  [
    "apps/webapp/src/other-hook.ts",
    `import { useOs } from "@mantine/hooks";\nexport const hook = useOs;`,
    0,
  ],
];

let projectDir;
const counts = new Map();

before(() => {
  projectDir = mkdtempSync(join(tmpdir(), "biome-clipboard-helper-"));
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
    assert.match(diagnostic.message, CLIPBOARD_RE, "plugin failed to run");
    const file = diagnostic.location.path.replaceAll("\\", "/");
    counts.set(file, (counts.get(file) ?? 0) + 1);
  }
});

after(() => {
  if (projectDir) {
    rmSync(projectDir, { force: true, recursive: true });
  }
});

describe("use-clipboard-helper Biome plugin", () => {
  for (const [path, , expected] of CASES) {
    it(`reports ${expected} in ${path}`, () => {
      assert.equal(counts.get(path) ?? 0, expected);
    });
  }
});
