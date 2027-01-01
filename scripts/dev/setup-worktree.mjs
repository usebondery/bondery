/**
 * Tool-neutral setup for a fresh git worktree or clone. Orca (`orca.yaml`), Cursor
 * (`.cursor/worktrees.json`), Claude Code (SessionStart in `.agents/hooks/hooks.json`), VS Code
 * (folder-open task) and a plain terminal (`pnpm run setup:worktree`) all call this one script.
 *
 * Flags:
 *   --if-needed  skip setup when dependencies and env files exist (fast, for hooks); still seed a
 *                missing CodeGraph index
 *
 * Env files are gitignored, so a fresh worktree starts without any. This script:
 *   1. installs dependencies
 *   2. seeds root `.env.local` from the primary checkout (keeps locally invented secrets)
 *   3. pulls the shared secrets from Infisical over it (`pnpm run env:pull` and `pnpm run env:pull:dev`)
 *   4. generates the per-app env files (`pnpm run env`)
 *   5. ensures a CodeGraph index — copies from the primary checkout when one exists, otherwise
 *      runs `codegraph init --yes` on the primary (or this checkout when it is the primary)
 *   6. builds the workspace packages so typecheck and the pre-commit hook work
 *
 * Steps 3 to 6 warn instead of failing, so a missing `infisical login` or CodeGraph CLI never
 * blocks the worktree.
 * Run it by hand with `pnpm run setup:worktree`.
 */

import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { backup, DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

import { seedPlaneMcpEnv } from "./plane-mcp-env.mjs";

const DEEPL_KEY_REL = ".agents/tools/deepl.env.local";

/**
 * Copies the gitignored DeepL key file from the primary checkout when this worktree has none.
 * `env:pull:dev` fills it from Infisical afterwards when the CLI is logged in, so this only
 * matters without it.
 */
function seedDeeplKey(repoRoot, primaryRoot) {
  const target = join(repoRoot, DEEPL_KEY_REL);
  const source = primaryRoot ? join(primaryRoot, DEEPL_KEY_REL) : null;
  if (existsSync(target) || !source || source === target || !existsSync(source)) {
    return;
  }
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(source, target);
  console.log(`Copied ${DEEPL_KEY_REL} from ${primaryRoot}`);
}

async function main() {
  const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
  const shell = process.platform === "win32";

  const warnings = [];
  const ifNeeded = process.argv.includes("--if-needed");

  /** Primary checkout: Orca and Conductor set a root path, Cursor sets ROOT_WORKTREE_PATH. */
  function findPrimaryRoot() {
    // biome-ignore lint/suspicious/noUndeclaredEnvVars: set by worktree tools, not a turbo task input
    const fromEnv = process.env.ORCA_ROOT_PATH ?? process.env.ROOT_WORKTREE_PATH;
    if (fromEnv) {
      return resolve(fromEnv);
    }
    // Any tool: the primary checkout owns the shared .git directory.
    const result = spawnSync("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], {
      cwd: repoRoot,
      encoding: "utf-8",
    });
    const commonDir = result.status === 0 ? result.stdout.trim() : "";
    return commonDir.endsWith(".git") ? resolve(dirname(commonDir)) : null;
  }

  const primaryRoot = findPrimaryRoot();

  const worktreeIndex = join(repoRoot, ".codegraph", "codegraph.db");

  /**
   * Copy a CodeGraph index from `sourceRoot` into this worktree.
   *
   * The database is gitignored, so a new worktree has `.codegraph/` without it and CodeGraph reports
   * "not indexed". Copying and syncing takes about a minute; a fresh index takes far longer. The copy
   * uses SQLite's backup API, not a file copy, because the primary database is live (WAL mode) and a
   * raw copy can be inconsistent.
   */
  async function copyCodeGraphFrom(sourceRoot) {
    const sourceIndex = join(sourceRoot, ".codegraph", "codegraph.db");
    if (!existsSync(sourceIndex)) {
      return false;
    }
    mkdirSync(dirname(worktreeIndex), { recursive: true });
    const source = new DatabaseSync(sourceIndex, { readOnly: true });
    try {
      await backup(source, worktreeIndex);
    } finally {
      source.close();
    }
    console.log(`Copied the CodeGraph index from ${sourceRoot}`);
    run("codegraph", ["sync", "."], { optional: true });
    return true;
  }

  function primaryCodeGraphDb() {
    return primaryRoot ? join(primaryRoot, ".codegraph", "codegraph.db") : null;
  }

  /** Build the index in `initRoot` when no primary copy exists. */
  function initCodeGraph(initRoot) {
    console.log(`No CodeGraph index to copy; running codegraph init in ${initRoot}`);
    return run("codegraph", ["init", "--yes", "."], { cwd: initRoot, optional: true });
  }

  /**
   * Ensure this worktree has a CodeGraph index. Prefer copying from the primary checkout; otherwise
   * build one on the primary (so later worktrees can copy) or on this checkout when it is the primary.
   */
  async function ensureCodeGraph() {
    if (existsSync(worktreeIndex)) {
      console.log("CodeGraph index already present");
      return;
    }

    const primaryDb = primaryCodeGraphDb();
    if (primaryRoot && primaryRoot !== repoRoot && primaryDb && existsSync(primaryDb)) {
      await copyCodeGraphFrom(primaryRoot);
      return;
    }

    const initRoot = primaryRoot ?? repoRoot;
    const initDb = join(initRoot, ".codegraph", "codegraph.db");
    if (!existsSync(initDb) && !initCodeGraph(initRoot)) {
      return;
    }

    if (initRoot !== repoRoot) {
      await copyCodeGraphFrom(initRoot);
    }
  }

  const needsCodeGraph = !existsSync(worktreeIndex);

  if (
    ifNeeded &&
    existsSync(join(repoRoot, "node_modules")) &&
    existsSync(join(repoRoot, ".env.local")) &&
    existsSync(join(repoRoot, "apps/api/.env.development.local"))
  ) {
    // Dependencies and env files exist. A worktree set up before CodeGraph seeding still needs it.
    if (needsCodeGraph) {
      step("Ensure CodeGraph index");
      await ensureCodeGraph();
    }
    return;
  }

  function step(title) {
    console.log(`\n[worktree-setup] ${title}`);
  }

  function run(command, args, { optional = false, env = {}, cwd = repoRoot } = {}) {
    // pnpm and codegraph are .cmd shims on Windows, which need a shell, and `shell` is true only
    // there. Every command and argument is fixed in this script.
    // nosemgrep: javascript.lang.security.audit.spawn-shell-true.spawn-shell-true
    const result = spawnSync(command, args, {
      cwd,
      env: { ...process.env, ...env },
      shell,
      stdio: "inherit",
    });
    if (result.status === 0) {
      return true;
    }
    const line = `${command} ${args.join(" ")} exited with ${result.status ?? "a signal"}`;
    if (!optional) {
      console.error(`[worktree-setup] ${line}`);
      process.exitCode = result.status ?? 1;
      return;
    }
    warnings.push(line);
    return false;
  }

  step("Install dependencies");
  run("pnpm", ["install"]);

  step("Seed .env.local");
  const targetEnv = join(repoRoot, ".env.local");
  const sourceEnv = primaryRoot ? join(primaryRoot, ".env.local") : null;
  if (existsSync(targetEnv)) {
    console.log(".env.local already exists, keeping it");
  } else if (sourceEnv && primaryRoot !== repoRoot && existsSync(sourceEnv)) {
    copyFileSync(sourceEnv, targetEnv);
    console.log(`Copied .env.local from ${primaryRoot}`);
  } else {
    console.log("No primary .env.local to copy; env:pull will create one from the example");
  }

  step("Seed Plane MCP env");
  seedPlaneMcpEnv(repoRoot, primaryRoot);

  step("Seed DeepL key");
  seedDeeplKey(repoRoot, primaryRoot);

  /**
   * Keys the developer sets for local dev that Infisical holds production values for. env:pull would
   * overwrite them (the real SMTP host breaks the API's Mailpit-only dev check and could send real
   * email), so they are read before the pull and written back after it.
   */
  const LOCAL_ONLY_KEYS = ["BONDERY_PRIVATE_EMAIL_HOST", "BONDERY_PRIVATE_EMAIL_PORT"];

  function readLocalOnlyValues() {
    if (!existsSync(targetEnv)) {
      return {};
    }
    const text = readFileSync(targetEnv, "utf-8");
    const values = {};
    for (const key of LOCAL_ONLY_KEYS) {
      const match = text.match(new RegExp(`^${RegExp.escape(key)}=(.*)$`, "mu"));
      if (match) {
        values[key] = match[1];
      }
    }
    return values;
  }

  function restoreLocalOnlyValues(values) {
    if (!existsSync(targetEnv) || Object.keys(values).length === 0) {
      return;
    }
    let text = readFileSync(targetEnv, "utf-8");
    for (const [key, value] of Object.entries(values)) {
      text = text.replace(new RegExp(`^${RegExp.escape(key)}=.*$`, "mu"), () => `${key}=${value}`);
    }
    writeFileSync(targetEnv, text);
    console.log(`Kept local values for ${Object.keys(values).join(", ")}`);
  }

  step("Pull shared secrets from Infisical");
  const localOnlyValues = readLocalOnlyValues();
  if (!run("pnpm", ["run", "env:pull"], { optional: true }) && !existsSync(targetEnv)) {
    warnings.push("No .env.local. Run `infisical login`, then `pnpm run env:pull`.");
  }

  restoreLocalOnlyValues(localOnlyValues);

  step("Pull dev secrets from Infisical");
  run("pnpm", ["run", "env:pull:dev"], { optional: true });

  step("Generate per-app env files");
  run("pnpm", ["run", "env"], { optional: true });

  step("Ensure CodeGraph index");
  await ensureCodeGraph();

  step("Build workspace packages");
  run("pnpm", ["turbo", "run", "build", "--filter=./packages/*"], {
    env: {
      DATABASE_URL:
        process.env.DATABASE_URL ??
        "postgresql://placeholder:placeholder@localhost:5432/placeholder",
    },
    optional: true,
  });

  if (warnings.length > 0) {
    console.warn("\n[worktree-setup] Finished with warnings:");
    for (const warning of warnings) {
      console.warn(`  - ${warning}`);
    }
    console.warn("Fix them and re-run `pnpm run setup:worktree`.");
  } else {
    console.log("\n[worktree-setup] Done");
  }
}

main().then(
  () => undefined,
  (error) => {
    console.error(error);
  },
);
