/**
 * Fail when committed tray PNGs drift from the branding logo and badge painter.
 *
 * Regenerates the images in memory and compares them with
 * `apps/bridge/src-tauri/icons/tray`. Run
 * `node scripts/pkg/generate-bridge-tray-icons.mjs` and keep the files.
 *
 * Usage: node scripts/check/check-bridge-tray-icons.mjs
 *        (pnpm run check:bridge-tray-icons)
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { renderTrayIcons, TRAY_ICON_DIR } from "../pkg/generate-bridge-tray-icons.mjs";
import { createCheck } from "./check-report.mjs";

const repoRoot = join(fileURLToPath(new URL(".", import.meta.url)), "../..");
const iconDir = join(repoRoot, TRAY_ICON_DIR);

/**
 * File names whose bytes differ between two snapshots.
 *
 * @param {Map<string, Buffer | string>} before
 * @param {Map<string, Buffer | string>} after
 * @returns {string[]}
 */
function trayIconDrift(before, after) {
  const names = new Set([...before.keys(), ...after.keys()]);
  const drifted = [];
  for (const name of [...names].sort((left, right) => left.localeCompare(right))) {
    const left = before.get(name);
    const right = after.get(name);
    if (left === undefined || right === undefined) {
      drifted.push(name);
      continue;
    }
    const leftBytes = Buffer.isBuffer(left) ? left : Buffer.from(left);
    const rightBytes = Buffer.isBuffer(right) ? right : Buffer.from(right);
    if (!leftBytes.equals(rightBytes)) {
      drifted.push(name);
    }
  }
  return drifted;
}

/**
 * @returns {Map<string, Buffer>}
 */
function snapshot() {
  /** @type {Map<string, Buffer>} */
  const files = new Map();
  let names;
  try {
    names = readdirSync(iconDir)
      .filter((name) => name.endsWith(".png"))
      .sort((left, right) => left.localeCompare(right));
  } catch {
    return files;
  }
  for (const name of names) {
    files.set(`${TRAY_ICON_DIR}/${name}`, readFileSync(join(iconDir, name)));
  }
  return files;
}

async function main() {
  const check = createCheck("bridge-tray-icons");
  const before = snapshot();
  let generated;
  try {
    generated = await renderTrayIcons();
  } catch (error) {
    check.add(
      `Run \`node scripts/pkg/generate-bridge-tray-icons.mjs\` after you fix the tray icon generator. ${error}`,
    );
    check.ok();
    return;
  }
  const drifted = trayIconDrift(before, generated);
  if (drifted.length > 0) {
    check.add(
      `Review \`${TRAY_ICON_DIR}\` (${drifted.join(", ")}). Run \`node scripts/pkg/generate-bridge-tray-icons.mjs\` and keep the generated files.`,
    );
  }
  check.ok(`${generated.size} tray PNG(s)`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}

export { trayIconDrift };
