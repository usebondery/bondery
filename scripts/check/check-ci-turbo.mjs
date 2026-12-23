/**
 * Fail when CI or a Dockerfile builds workspace packages without the Turbo remote cache.
 *
 * The remote cache only helps a build that goes through turbo, with credentials, using the
 * turbo version the repo pins. Each rule below guards one way a build silently loses it:
 *
 * - The root `package.json` pins turbo exactly. Every `turbo prune` reads that version, so a
 *   range would let prune and build run different versions.
 * - No workflow, action, or Dockerfile writes a literal `turbo@<version>`. It drifts from the pin.
 * - No workflow, action, or Dockerfile builds with `pnpm -r … build` or `pnpm --filter … build`.
 *   pnpm never reads the remote cache and, with `--filter`, does not build dependencies first.
 * - No workflow reads the credentials from GitHub (`secrets.BONDERY_OPS_TURBO_*`,
 *   `vars.BONDERY_OPS_TURBO_*`). They live in Infisical production `/turbo-remote-cache`.
 * - A job that uses the `turbo-remote-cache` or `docker-verify-build` action can request an OIDC
 *   token (`id-token: write`). Without one the action has no credentials to fetch.
 *
 * Escape hatch: the tracked exception marker from `check-no-workarounds` on the offending line.
 *
 * Usage: node scripts/check/check-ci-turbo.mjs   (pnpm run check:ci-turbo)
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { parse } from "yaml";

import { ALLOW_MARKER } from "./check-no-workarounds.mjs";
import { createCheck } from "./check-report.mjs";

const ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "../..");

const LINE_BREAK_RE = /\r?\n/u;
const EXACT_VERSION_RE = /^\d+\.\d+\.\d+$/u;
const LITERAL_TURBO_VERSION_RE = /\bturbo@\d/u;
const PNPM_PACKAGE_BUILD_RE =
  /\bpnpm\b(?=[^\n]*\s(?:-r|--recursive|--filter|-F)(?:\s|=))[^\n]*\s(?:run\s+)?build\b/u;
const TURBO_BUILD_RE = /\bturbo\s+(?:run\s+)?build\b/u;
const GITHUB_TURBO_CREDENTIAL_RE = /\b(?:secrets|vars)\.BONDERY_OPS_TURBO_/u;
const OIDC_ACTIONS_RE = /\/actions\/shared\/(?:turbo-remote-cache|docker-verify-build)\b/u;

/**
 * @param {string} root
 * @param {string} filePath
 */
function toRepoPath(root, filePath) {
  return relative(root, filePath).split(sep).join("/");
}

/**
 * Workflows, composite actions, and Dockerfiles under `root`.
 *
 * @param {string} root
 * @returns {{ path: string, text: string }[]}
 */
function collectFiles(root) {
  /** @type {string[]} */
  const paths = [];
  const workflows = join(root, ".github/workflows");
  if (existsSync(workflows)) {
    for (const name of readdirSync(workflows)) {
      if (name.endsWith(".yml") || name.endsWith(".yaml")) {
        paths.push(join(workflows, name));
      }
    }
  }
  const actions = join(root, ".github/actions");
  if (existsSync(actions)) {
    for (const entry of readdirSync(actions, { recursive: true, withFileTypes: true })) {
      if (entry.isFile() && (entry.name === "action.yml" || entry.name === "action.yaml")) {
        paths.push(join(entry.parentPath, entry.name));
      }
    }
  }
  const apps = join(root, "apps");
  if (existsSync(apps)) {
    for (const app of readdirSync(apps)) {
      const dockerfile = join(apps, app, "Dockerfile");
      if (existsSync(dockerfile)) {
        paths.push(dockerfile);
      }
    }
  }
  return paths.map((filePath) => ({
    path: toRepoPath(root, filePath),
    text: readFileSync(filePath, "utf8"),
  }));
}

/**
 * @param {unknown} permissions
 * @returns {boolean}
 */
function grantsIdToken(permissions) {
  if (permissions === "write-all") {
    return true;
  }
  return (
    permissions !== null &&
    typeof permissions === "object" &&
    /** @type {Record<string, unknown>} */ (permissions)["id-token"] === "write"
  );
}

/**
 * Jobs whose steps use an action that needs an OIDC token, but cannot request one. A job's
 * own `permissions` replace the workflow's, so the workflow's only count when the job sets none.
 *
 * @param {string} path
 * @param {string} text
 * @returns {string[]}
 */
function findJobsWithoutIdToken(path, text) {
  const workflow = parse(text);
  const jobs = workflow?.jobs;
  if (jobs === null || typeof jobs !== "object") {
    return [];
  }
  /** @type {string[]} */
  const violations = [];
  for (const [jobName, job] of Object.entries(jobs)) {
    const steps = Array.isArray(job?.steps) ? job.steps : [];
    const needsToken = steps.some(
      (step) => typeof step?.uses === "string" && OIDC_ACTIONS_RE.test(step.uses),
    );
    if (!needsToken) {
      continue;
    }
    const permissions = job.permissions === undefined ? workflow.permissions : job.permissions;
    if (!grantsIdToken(permissions)) {
      violations.push(
        `${path}: job \`${jobName}\` fetches the Turbo remote cache credentials from Infisical over OIDC but cannot request a token. Add \`id-token: write\` to its \`permissions\`.`,
      );
    }
  }
  return violations;
}

/**
 * @param {{ files: { path: string, text: string }[], rootTurboVersion: unknown }} input
 * @returns {string[]}
 */
function findViolations({ files, rootTurboVersion }) {
  /** @type {string[]} */
  const violations = [];
  if (typeof rootTurboVersion !== "string" || !EXACT_VERSION_RE.test(rootTurboVersion)) {
    violations.push(
      `package.json: devDependencies.turbo is \`${String(rootTurboVersion)}\`. Pin an exact version (for example \`2.11.14\`): every \`turbo prune\` reads it, so prune and build use the same turbo.`,
    );
  }
  for (const { path, text } of files) {
    const lines = text.split(LINE_BREAK_RE);
    for (const [index, line] of lines.entries()) {
      if (ALLOW_MARKER.test(line)) {
        continue;
      }
      const where = `${path}:${index + 1}`;
      if (LITERAL_TURBO_VERSION_RE.test(line)) {
        violations.push(
          `${where}: a literal turbo version drifts from the root package.json pin. Use \`pnx "turbo@$(node -p 'require("./package.json").devDependencies.turbo')"\`.`,
        );
      }
      if (PNPM_PACKAGE_BUILD_RE.test(line) && !TURBO_BUILD_RE.test(line)) {
        violations.push(
          `${where}: pnpm builds workspace packages without the Turbo remote cache. Use \`pnpm exec turbo run build --filter=<package>\` (\`<package>^...\` for its dependencies only).`,
        );
      }
      if (GITHUB_TURBO_CREDENTIAL_RE.test(line)) {
        violations.push(
          `${where}: the Turbo remote cache credentials live in Infisical production /turbo-remote-cache, not GitHub. Use the \`turbo-remote-cache\` action and read \`env.TURBO_TOKEN\` / \`env.TURBO_TEAM\`.`,
        );
      }
    }
    if (path.startsWith(".github/workflows/")) {
      violations.push(...findJobsWithoutIdToken(path, text));
    }
  }
  return violations;
}

function main() {
  const check = createCheck("check-ci-turbo");
  const rootPackage = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
  const files = collectFiles(ROOT);
  for (const message of findViolations({
    files,
    rootTurboVersion: rootPackage.devDependencies?.turbo,
  })) {
    // Each message already names the file and the fix.
    check.add(message); // diagnostic-message: remedy-in-value findViolations()
  }
  check.ok(`${files.length} files`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}

export { findViolations };
