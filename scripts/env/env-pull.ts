/**
 * Pull shared team secrets from Infisical into root `.env.local`.
 *
 *   pnpm run env:pull
 *
 * Prerequisites:
 *   - Infisical CLI installed and logged in (`infisical login`)
 *   - `.infisical.json` at repo root (committed; copy from `.infisical.json.example` only for a different project)
 *
 * Which keys are pulled is defined by `syncable: true` on manifest entries.
 * Dev-only secrets that are not manifest keys (e.g. PLANE_API_KEY) are pulled
 * by `pnpm run env:pull:dev` instead.
 */

import { copyFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { createCliLogger } from "@bondery/helpers/cli";
import { getSyncableEnvVars } from "../../packages/helpers/src/env/index.ts";
import {
  commandExists,
  exportInfisicalSecrets,
  INFISICAL_CONFIG_EXAMPLE,
  readInfisicalConfig,
  repoRoot,
  run,
} from "./env-infisical.js";
import { upsertEnvAssignments } from "./env-upsert.js";

const log = createCliLogger("env:pull");

const ROOT_ENV = join(repoRoot, ".env.local");
const ROOT_ENV_EXAMPLE = join(repoRoot, ".env.local.example");

function ensureRootEnvFile() {
  if (existsSync(ROOT_ENV)) {
    return;
  }
  if (!existsSync(ROOT_ENV_EXAMPLE)) {
    log.error("Missing .env.local — run pnpm run setup:dev first");
    process.exitCode = 1;
    return;
  }
  copyFileSync(ROOT_ENV_EXAMPLE, ROOT_ENV);
  log.warn("Created .env.local from example");
}

function main() {
  const syncable = getSyncableEnvVars();
  if (syncable.length === 0) {
    log.error("No manifest entries have syncable: true — nothing to pull");
    process.exitCode = 1;
    return;
  }

  if (!commandExists("infisical")) {
    log.error("Infisical CLI not found on PATH");
    log.info("Install: https://infisical.com/docs/cli/overview");
    process.exitCode = 1;
    return;
  }

  if (!existsSync(INFISICAL_CONFIG_EXAMPLE)) {
    log.warn("Missing .infisical.json.example — see docs/contributing/environment.mdx");
  }

  const infisical = readInfisicalConfig(log);
  if (process.exitCode) {
    return;
  }
  ensureRootEnvFile();

  log.step(1, 2, `Export from Infisical (${infisical.environment}${infisical.secretsPath})`);
  const remote = exportInfisicalSecrets(infisical, log);

  const updates: Record<string, string> = {};
  const missing: string[] = [];

  for (const entry of syncable) {
    const value = remote[entry.canonical];
    if (value === undefined || value === "") {
      missing.push(entry.canonical);
      continue;
    }
    updates[entry.canonical] = value;
  }

  if (Object.keys(updates).length === 0) {
    log.error("No syncable keys found in Infisical export");
    if (missing.length > 0) {
      log.info(`Expected: ${missing.join(", ")}`);
    }
    process.exitCode = 1;
    return;
  }

  upsertEnvAssignments(ROOT_ENV, updates);
  log.success(`Updated ${Object.keys(updates).length} key(s) in .env.local`);
  for (const key of Object.keys(updates).sort((left, right) => left.localeCompare(right))) {
    log.info(`  ${key}`);
  }

  if (missing.length > 0) {
    log.warn(`Not found in Infisical export: ${missing.join(", ")}`);
  }

  log.step(2, 2, "Sync app env files (development)");
  run("pnpm run env:development");
  log.success("env:pull complete");
}

main();
