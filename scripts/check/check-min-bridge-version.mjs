#!/usr/bin/env node
/**
 * MIN_BRIDGE_VERSION is the oldest Bondery Bridge the API accepts (HTTP 426).
 * The Bridge uses its own semver. It does not follow the server CalVer, and
 * GitHub release tags are server releases, so this check does not read them.
 *
 *   node scripts/check/check-min-bridge-version.mjs
 */
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const VERSION_RE = /^(?<major>\d+)\.(?<minor>\d+)\.(?<patch>\d+)$/u;
const MIN_BRIDGE_VERSION_RE = /export const MIN_BRIDGE_VERSION: string = "(?<version>[^"]*)";/u;

/**
 * What is wrong with the Bridge floor.
 * @param {string} min
 * @returns {string[]}
 */
function bridgeVersionFailures(min) {
  if (!VERSION_RE.test(min)) {
    return [`MIN_BRIDGE_VERSION ${JSON.stringify(min)} is not a 3-part semver X.Y.Z.`];
  }
  return [];
}

function readMinBridgeVersion(root) {
  const paths = readFileSync(join(root, "packages/helpers/src/globals/paths.ts"), "utf8");
  const min = MIN_BRIDGE_VERSION_RE.exec(paths)?.groups?.version;
  if (min === undefined) {
    throw new Error("Could not find MIN_BRIDGE_VERSION in packages/helpers/src/globals/paths.ts");
  }
  return min;
}

function main() {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
  const min = readMinBridgeVersion(root);
  return report(bridgeVersionFailures(min), `MIN_BRIDGE_VERSION ${min} is X.Y.Z`);
}

function report(failures, okMessage) {
  if (failures.length === 0) {
    console.log(`check-min-bridge-version: ${okMessage}`);
    return 0;
  }
  for (const failure of failures) {
    console.error(`check-min-bridge-version: ${failure}`);
  }
  return 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = main();
}

export { bridgeVersionFailures };
