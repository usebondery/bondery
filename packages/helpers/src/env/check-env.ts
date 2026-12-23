import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { BootReporter } from "#boot/report.js";

/**
 * Configuration for environment variable validation
 */

/** Where a check reads an app's local env file from. */
function envFilePathFor(config: EnvCheckSource): string {
  return resolve(config.appPath, `.env.${config.environment}.local`);
}

export interface EnvCheckConfig {
  /** Absolute path to the app directory */
  appPath: string;
  /** Environment type: 'production' or 'development' */
  environment: "production" | "development";
  /** List of required environment variable names */
  requiredVars: string[];
}

/**
 * Parses an .env file and returns key-value pairs.
 * Strips surrounding single/double quotes from values.
 */
/** Parse dotenv assignment lines (no comments). */
export function parseEnvContent(content: string): Record<string, string> {
  const env: Record<string, string> = {};

  for (const line of content.split("\n")) {
    const trimmedLine = line.trim();
    if (!trimmedLine || trimmedLine.startsWith("#")) {
      continue;
    }
    const eqIndex = trimmedLine.indexOf("=");
    if (eqIndex <= 0) {
      continue;
    }
    const key = trimmedLine.slice(0, eqIndex).trim();
    let value = trimmedLine.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (key) {
      env[key] = value;
    }
  }

  return env;
}

export function parseEnvFile(filePath: string): Record<string, string> {
  if (!existsSync(filePath)) {
    return {};
  }

  return parseEnvContent(readFileSync(filePath, "utf-8"));
}

export interface EnvCheckSource {
  /** Absolute path to the app directory */
  appPath: string;
  /** Environment type: 'production' or 'development' */
  environment: "production" | "development";
}

/**
 * The environment a check reads: the app's local env file, with `process.env` winning.
 *
 * `checkEnvVariables` reads the same merge. A caller that must decide *which* variables are
 * required, such as the startup validator asking the feature registry which features the
 * operator switched on, needs the merged values before it can build that list.
 */
export function readEnvCheckSource(config: EnvCheckSource): Record<string, string | undefined> {
  return { ...parseEnvFile(envFilePathFor(config)), ...process.env };
}

/**
 * Checks if all required environment variables are defined.
 * Throws when any required variable is missing.
 *
 * @param config - Configuration object for env validation
 * @throws {Error} When required variables are missing. The message lists those names.
 *
 * @example
 * ```typescript
 * checkEnvVariables({
 *   environment: 'production',
 *   appPath: __dirname,
 *   requiredVars: ['API_URL', 'API_KEY']
 * });
 * ```
 */
export function checkEnvVariables(config: EnvCheckConfig): void {
  const { environment, requiredVars } = config;
  const envFile = `.env.${environment}.local`;
  const fileExists = existsSync(envFilePathFor(config));
  const source = fileExists ? envFile : "process.env";
  const step = "Checking environment variables";

  const reporter = new BootReporter();
  reporter.beginStep(step);

  // Merge with process.env (process.env takes precedence for CI/CD)
  const allEnv = readEnvCheckSource(config);
  const missing = requiredVars.filter((varName) => !allEnv[varName]);

  if (missing.length === 0) {
    reporter.endStep(
      step,
      `Checked ${requiredVars.length} ${environment} environment variables from ${source}`,
    );
    return;
  }

  reporter.failStep(step, new Error(`${missing.length} required variable(s) missing`));
  for (const varName of missing) {
    console.error(`  - ${varName}`);
  }
  console.error(
    fileExists
      ? `Add them to ${envFile} or set them in your environment.`
      : "Set them in your deployment environment (for example Dokploy or GitHub Actions).",
  );
  throw new Error(`Missing required environment variables: ${missing.join(", ")}`);
}
