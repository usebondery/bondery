/**
 * Deploys one Dokploy Compose app through the Dokploy API, after CI tested its images.
 *
 * It keeps Autodeploy off on the app first. With Autodeploy on, a push to the app's branch deploys
 * the new compose file before the smoke.
 *
 * The production product stack is refused: pin-dokploy-version.mjs deploys it, at a pinned version
 * and after the `production-containers` approval.
 *
 * Prerequisites: the Dokploy keys (`BONDERY_OPS_DOKPLOY_*`) are loaded into process.env, from
 * Infisical staging for a beta target and from Infisical production otherwise.
 *
 * Usage:
 *   node deploy/scripts/deploy-dokploy-app.mjs --target website|website-beta|services-beta [--title text]
 */

import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import {
  deployCompose,
  disableAutoDeploy,
  readDokployConfig,
} from "./sync-infisical-to-dokploy.mjs";

const TARGETS = new Set(["website", "website-beta", "services-beta"]);

/** @param {string[]} problems */
function fail(problems) {
  for (const line of problems) {
    console.error(line);
  }
  return 1;
}

/** @returns {Promise<number>} the process exit code */
async function main() {
  const { values } = parseArgs({
    options: {
      target: { default: "", type: "string" },
      title: { default: "CI deploy", type: "string" },
    },
  });
  const { target, title } = values;
  if (!TARGETS.has(target)) {
    return fail([
      `deploy-dokploy-app: --target must be one of ${[...TARGETS].join(", ")}, not "${target}"`,
    ]);
  }

  const config = readDokployConfig(process.env, target);
  if (!config.ok) {
    return fail(config.problems);
  }
  const locked = await disableAutoDeploy(config.value);
  if (!locked.ok) {
    return fail(locked.problems);
  }
  const started = await deployCompose(config.value, title);
  if (!started.ok) {
    return fail(started.problems);
  }
  console.log(`deploy-dokploy-app: started the ${target} deploy`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await main();
}
