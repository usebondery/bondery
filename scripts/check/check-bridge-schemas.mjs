/**
 * Fail when the Bridge JSON Schema files drift from `@bondery/schemas/bridge`.
 *
 * Builds the schema package, regenerates `apps/bridge/src-tauri/schemas`, and
 * compares the files with the tree from before the write.
 *
 * Usage: node scripts/check/check-bridge-schemas.mjs
 *        (pnpm run check:bridge-schemas)
 */
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { createCheck } from "./check-report.mjs";

const repoRoot = join(fileURLToPath(new URL(".", import.meta.url)), "../..");
const schemaDir = join(repoRoot, "apps/bridge/src-tauri/schemas");

/**
 * File names whose bytes differ between two snapshots.
 *
 * @param {Map<string, string>} before
 * @param {Map<string, string>} after
 * @returns {string[]}
 */
function schemaFileDrift(before, after) {
  const names = new Set([...before.keys(), ...after.keys()]);
  const drifted = [];
  for (const name of [...names].sort((left, right) => left.localeCompare(right))) {
    if (before.get(name) !== after.get(name)) {
      drifted.push(name);
    }
  }
  return drifted;
}

/**
 * @returns {Map<string, string>}
 */
function snapshot() {
  /** @type {Map<string, string>} */
  const files = new Map();
  let names;
  try {
    names = readdirSync(schemaDir)
      .filter((name) => name.endsWith(".json"))
      .sort((left, right) => left.localeCompare(right));
  } catch {
    return files;
  }
  for (const name of names) {
    files.set(name, readFileSync(join(schemaDir, name), "utf8"));
  }
  return files;
}

function main() {
  const check = createCheck("bridge-schemas");
  const before = snapshot();

  // On Windows `pnpm` is a `.cmd` file, which needs a shell. Every argument is a fixed string.
  const build = spawnSync("pnpm", ["--filter", "@bondery/schemas", "run", "build"], {
    cwd: repoRoot,
    shell: process.platform === "win32",
    stdio: "inherit",
  });
  if ((build.status ?? 1) !== 0) {
    check.add("Run `pnpm --filter @bondery/schemas run build` and fix the schema package.");
    check.ok();
    return;
  }

  const exported = spawnSync(process.execPath, ["scripts/pkg/export-bridge-json-schema.mjs"], {
    cwd: repoRoot,
    stdio: "inherit",
  });
  if ((exported.status ?? 1) !== 0) {
    check.add(
      "Run `node scripts/pkg/export-bridge-json-schema.mjs` and fix the Bridge schema exporter.",
    );
    check.ok();
    return;
  }

  const drifted = schemaFileDrift(before, snapshot());
  if (drifted.length > 0) {
    check.add(
      `Review \`apps/bridge/src-tauri/schemas\` (${drifted.join(", ")}). Run \`pnpm run check:bridge-schemas\` and keep the generated files.`,
    );
  }
  check.ok(`${before.size} schema file(s)`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}

export { schemaFileDrift };
