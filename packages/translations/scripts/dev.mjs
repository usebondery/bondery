/**
 * Dev locale watcher: regenerate `src/generated/resources.ts` when a locale file is added,
 * removed or renamed.
 *
 * Dev reads this package from `src` (docs/adr/0039-workspace-packages-source-in-dev.mdx), so a
 * content edit needs no copy or compile: the dev webapp reads locale JSON from `src/locales` on
 * each request (`diskResourceLoader`), and the dev API watches `packages/translations/src` and
 * restarts. Only the generated resource map, which imports every locale file by path, has to
 * follow a change to the set of files.
 *
 * Usage: node scripts/dev.mjs   (pnpm --filter @bondery/translations run dev)
 */
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, watch } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const POLL_MS = 500;

const packageRoot = resolve(fileURLToPath(new URL(".", import.meta.url)), "..");
const srcLocales = join(packageRoot, "src", "locales");
const generateResourceMap = join(packageRoot, "scripts", "generate-resource-map.mjs");

/** Relative paths of every locale JSON file, sorted and joined: the file set fingerprint. */
function scanFileSet() {
  const files = [];
  function walk(dir) {
    if (!existsSync(dir)) {
      return;
    }
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const fullPath = join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.name.endsWith(".json")) {
        files.push(relative(srcLocales, fullPath).split(sep).join("/"));
      }
    }
  }
  walk(srcLocales);
  return files.sort((a, b) => Number(a > b) - Number(a < b));
}

function runResourceMap() {
  const result = spawnSync(process.execPath, [generateResourceMap], {
    cwd: packageRoot,
    stdio: "inherit",
  });
  if (result.status !== 0) {
    throw new Error(`generate-resource-map exited ${result.status ?? "null"}`);
  }
}

function main() {
  runResourceMap();
  let files = scanFileSet();
  let fileSet = files.join("\n");
  console.log(`[translations] watching ${files.length} locale JSON files`);

  // fs.watch only marks the tree dirty; the poll does the work, so a missed or duplicate
  // event (Windows sends `rename` for atomic saves) costs one directory scan.
  let dirty = false;
  try {
    watch(srcLocales, { recursive: true }, () => {
      dirty = true;
    });
  } catch (error) {
    console.warn("[translations] fs.watch unavailable; scanning on every poll", error);
    setInterval(() => {
      dirty = true;
    }, POLL_MS);
  }

  setInterval(() => {
    if (!dirty) {
      return;
    }
    dirty = false;
    try {
      files = scanFileSet();
      const next = files.join("\n");
      if (next !== fileSet) {
        fileSet = next;
        runResourceMap();
        console.log(
          `[translations] locale file set changed (${files.length} files), resource map regenerated`,
        );
      }
    } catch (error) {
      console.error("[translations] resource map regeneration failed:", error);
    }
  }, POLL_MS);
}

main();
