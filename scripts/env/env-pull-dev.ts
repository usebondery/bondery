/**
 * Pull dev-only secrets from Infisical into local tool config files.
 *
 *   pnpm run env:pull:dev
 *   pnpm run env:pull:dev -- --list    (print the key NAMES in each folder, never the values)
 *
 * These keys are not `syncable` manifest entries — they are not app runtime
 * env vars, so `env:pull` does not touch them. Each target below names the
 * Infisical folder, the keys to pull, and the local dotenv file that receives
 * them.
 *
 * Prerequisites: same as `env:pull` (Infisical CLI + `.infisical.json`).
 */

import { copyFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { createCliLogger } from "@bondery/helpers/cli";
import {
  commandExists,
  exportInfisicalSecrets,
  INFISICAL_CONFIG_EXAMPLE,
  readInfisicalConfig,
  repoRoot,
} from "./env-infisical.js";
import { upsertEnvAssignments } from "./env-upsert.js";

const log = createCliLogger("env:pull:dev");

type DevSecretTarget = {
  /** Repo-relative dotenv file that receives the keys. */
  file: string;
  /** Repo-relative example copied when `file` does not exist yet. */
  example?: string;
  /** Infisical folder the keys live in (overrides `.infisical.json` secretsPath). */
  secretsPath: string;
  /** Infisical keys upserted into `file`. */
  keys: string[];
};

const DEV_SECRET_TARGETS: DevSecretTarget[] = [
  {
    example: ".agents/mcp/plane.env.local.example",
    file: ".agents/mcp/plane.env.local",
    keys: ["PLANE_API_KEY", "PLANE_WORKSPACE_SLUG"],
    secretsPath: "/sveetya-developer-tools",
  },
  {
    example: ".agents/tools/deepl.env.local.example",
    file: ".agents/tools/deepl.env.local",
    keys: ["DEEPL_API_KEY"],
    secretsPath: "/sveetya-developer-tools",
  },
];

function ensureTargetFile(target: DevSecretTarget) {
  const path = join(repoRoot, target.file);
  if (existsSync(path)) {
    return;
  }
  const examplePath = target.example ? join(repoRoot, target.example) : null;
  if (examplePath && existsSync(examplePath)) {
    copyFileSync(examplePath, path);
    log.warn(`Created ${target.file} from ${target.example}`);
    return;
  }
  log.warn(`Creating empty ${target.file}`);
}

function main() {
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

  const remoteByPath = new Map<string, Record<string, string>>();
  let wroteAny = false;

  if (process.argv.includes("--list")) {
    for (const secretsPath of new Set(DEV_SECRET_TARGETS.map((target) => target.secretsPath))) {
      const remote = exportInfisicalSecrets({ ...infisical, secretsPath }, log);
      if (process.exitCode) {
        return;
      }
      log.info(`Keys in ${infisical.environment}${secretsPath}:`);
      for (const key of Object.keys(remote).sort((left, right) => left.localeCompare(right))) {
        log.info(`  ${key}`);
      }
    }
    return;
  }

  for (const target of DEV_SECRET_TARGETS) {
    if (!remoteByPath.has(target.secretsPath)) {
      log.info(`Export from Infisical (${infisical.environment}${target.secretsPath})`);
      remoteByPath.set(
        target.secretsPath,
        exportInfisicalSecrets({ ...infisical, secretsPath: target.secretsPath }, log),
      );
      if (process.exitCode) {
        return;
      }
    }
    const remote = remoteByPath.get(target.secretsPath) ?? {};

    const updates: Record<string, string> = {};
    const missing: string[] = [];

    for (const key of target.keys) {
      const value = remote[key];
      if (value === undefined || value === "") {
        missing.push(key);
        continue;
      }
      updates[key] = value;
    }

    if (Object.keys(updates).length === 0) {
      log.warn(`No keys found in Infisical export for ${target.file}`);
      if (missing.length > 0) {
        log.info(`Expected: ${missing.join(", ")}`);
      }
      continue;
    }

    ensureTargetFile(target);
    upsertEnvAssignments(join(repoRoot, target.file), updates);
    wroteAny = true;
    log.success(`Updated ${target.file}`);
    for (const key of Object.keys(updates).sort((left, right) => left.localeCompare(right))) {
      log.info(`  ${key}`);
    }

    if (missing.length > 0) {
      log.warn(`Not found in Infisical export for ${target.file}: ${missing.join(", ")}`);
    }
  }

  if (!wroteAny) {
    process.exitCode = 1;
    return;
  }

  log.success("env:pull:dev complete");
}

main();
