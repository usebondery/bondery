/**
 * Runs one Grit plugin from biome/plugins over a set of sources. Biome runs plugins only on files
 * on disk, so the sources go into a throwaway project in the OS temp directory with a biome.json
 * that loads that plugin and nothing else.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const biomeBin = createRequire(join(repoRoot, "package.json")).resolve("@biomejs/biome/bin/biome");

/** The source of a real repository file, for a mutation case. */
export const readRepoFile = (path) => readFileSync(join(repoRoot, path), "utf8");

/**
 * Counts the diagnostics of one plugin per file, for a list of `[path, source]` files.
 * `message` must match every diagnostic, so a plugin that fails to load cannot pass as a finding.
 */
export function lintWithPlugin(plugin, message, files) {
  const dir = mkdtempSync(join(tmpdir(), "biome-plugin-"));
  try {
    writeFileSync(join(dir, "rule.grit"), readRepoFile(join("biome", "plugins", plugin)));
    writeFileSync(
      join(dir, "biome.json"),
      JSON.stringify({
        formatter: { enabled: false },
        linter: { enabled: true },
        plugins: ["./rule.grit"],
        root: true,
      }),
    );
    for (const [path, source] of files) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), `${source}\n`);
    }

    const result = spawnSync(
      process.execPath,
      [biomeBin, "lint", "--reporter=json", "--max-diagnostics=none", "."],
      { cwd: dir, encoding: "utf8" },
    );
    const counts = new Map();
    for (const diagnostic of JSON.parse(result.stdout).diagnostics) {
      if (diagnostic.category !== "plugin") {
        continue;
      }
      assert.match(diagnostic.message, message, "plugin failed to run");
      const file = diagnostic.location.path.replaceAll("\\", "/");
      counts.set(file, (counts.get(file) ?? 0) + 1);
    }
    return counts;
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
}
