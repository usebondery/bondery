/**
 * Shared Infisical CLI helpers for env:pull and env:pull:dev.
 */

import { execSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createCliLogger } from "@bondery/helpers/cli";
import { parseEnvContent } from "../../packages/helpers/src/env/index.ts";

const PATTERN_5C723F5C6E_RE = /\r?\n/u;

const __dirname = dirname(fileURLToPath(import.meta.url));

const INFISICAL_ENV_SLUGS = ["development", "staging", "production"] as const;

/** Renamed slugs — warn so local `.infisical.json` stays in sync with Infisical UI. */
const LEGACY_INFISICAL_ENV_SLUGS: Record<string, (typeof INFISICAL_ENV_SLUGS)[number]> = {
  dev: "development",
  prod: "production",
};

function resolveInfisicalExecutable(): { command: string; shell: boolean } {
  if (process.platform !== "win32") {
    return { command: "infisical", shell: false };
  }

  const where = spawnSync("cmd", ["/c", "where", "infisical.cmd"], { encoding: "utf-8" });
  const cmdPath = where.stdout?.trim().split(PATTERN_5C723F5C6E_RE)[0]?.trim();
  if (cmdPath) {
    const exe = join(dirname(cmdPath), "node_modules", "@infisical", "cli", "bin", "infisical.exe");
    if (existsSync(exe)) {
      return { command: exe, shell: false };
    }
  }

  return { command: "infisical.cmd", shell: true };
}

export const repoRoot = join(__dirname, "../..");

export const INFISICAL_CONFIG = join(repoRoot, ".infisical.json");
export const INFISICAL_CONFIG_EXAMPLE = join(repoRoot, ".infisical.json.example");

export type InfisicalConfig = {
  defaultEnvironment?: string;
  domain?: string;
  projectId?: string;
  /** Infisical folder path for env:pull (default `/`). Ignored by the Infisical CLI. */
  secretsPath?: string;
  /** Legacy Infisical project config field (same value as projectId). */
  workspaceId?: string;
};

export type InfisicalPullTarget = {
  environment: string;
  projectId: string;
  secretsPath: string;
  domain?: string;
};

export function run(cmd: string) {
  execSync(cmd, { cwd: repoRoot, stdio: "inherit" });
}

export function commandExists(name: string): boolean {
  const check = process.platform === "win32" ? "where" : "which";
  // `where` and the Infisical .cmd shim need a shell on Windows. `name` is a fixed command name
  // from the script's own callers.
  // nosemgrep: javascript.lang.security.audit.spawn-shell-true.spawn-shell-true
  const result = spawnSync(check, [name], {
    encoding: "utf-8",
    shell: process.platform === "win32",
  });
  return result.status === 0;
}

export function readInfisicalConfig(log = createCliLogger("env:pull")): InfisicalPullTarget {
  if (!existsSync(INFISICAL_CONFIG)) {
    log.error(`Missing ${INFISICAL_CONFIG}`);
    log.info("Restore .infisical.json from git, or copy .infisical.json.example and set projectId");
    process.exitCode = 1;
    return;
  }

  const raw = JSON.parse(readFileSync(INFISICAL_CONFIG, "utf-8")) as InfisicalConfig;
  const projectId = raw.projectId ?? raw.workspaceId;
  if (!projectId) {
    log.error(".infisical.json must include projectId (or workspaceId)");
    process.exitCode = 1;
    return;
  }

  const environment = raw.defaultEnvironment;
  if (!environment) {
    log.error(".infisical.json must include defaultEnvironment (Infisical slug, e.g. development)");
    process.exitCode = 1;
    return;
  }

  if (environment.includes(" ")) {
    log.warn(
      `defaultEnvironment "${environment}" contains spaces — Infisical slugs are lowercase single tokens (e.g. development)`,
    );
  }

  const legacyReplacement = LEGACY_INFISICAL_ENV_SLUGS[environment];
  if (legacyReplacement) {
    log.warn(
      `defaultEnvironment "${environment}" is a legacy slug — update .infisical.json to "${legacyReplacement}"`,
    );
  } else if (!INFISICAL_ENV_SLUGS.includes(environment as (typeof INFISICAL_ENV_SLUGS)[number])) {
    log.warn(
      `defaultEnvironment "${environment}" is not a known bondery-secrets slug (${INFISICAL_ENV_SLUGS.join(", ")})`,
    );
  }

  return {
    domain: raw.domain,
    environment,
    projectId,
    secretsPath: raw.secretsPath ?? "/",
  };
}

export function exportInfisicalSecrets(
  config: InfisicalPullTarget,
  log = createCliLogger("env:pull"),
): Record<string, string> {
  const { command, shell } = resolveInfisicalExecutable();
  const args = [
    "export",
    "--format=dotenv",
    `--projectId=${config.projectId}`,
    `--env=${config.environment}`,
    `--path=${config.secretsPath}`,
  ];

  if (config.domain) {
    args.push(`--domain=${config.domain}`);
  }

  // The Infisical CLI is a .cmd shim on Windows, which needs a shell, and `shell` is true only there.
  // The arguments are fixed flags plus values from the committed .infisical.json.
  // nosemgrep: javascript.lang.security.audit.spawn-shell-true.spawn-shell-true
  const result = spawnSync(command, args, {
    cwd: repoRoot,
    encoding: "utf-8",
    shell,
  });

  if (result.error) {
    log.error(`Failed to run Infisical CLI: ${result.error.message}`);
    if (process.platform === "win32") {
      log.info("Reinstall: pnpm install -g @infisical/cli");
    }
    process.exitCode = 1;
    return;
  }

  if (result.status !== 0) {
    log.error("infisical export failed");
    const detail = [result.stderr, result.stdout].filter(Boolean).join("\n").trim();
    if (detail) {
      for (const line of detail.split("\n")) {
        log.info(line);
      }
    } else {
      log.info(`Command: ${command} ${args.join(" ")}`);
    }
    process.exitCode = result.status ?? 1;
    return;
  }

  return parseEnvContent(result.stdout ?? "");
}
