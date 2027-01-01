/**
 * One fast command that checks only what your change touches.
 *
 * The loop for agents and people: write, run `pnpm run check:changed`, fix, report. A change is
 * done when this passes, not when it looks right.
 *
 * It compares the working tree (committed, staged, unstaged and new files) with the merge base
 * of `origin/main`, maps changed paths to the checks that can break, and runs them in parallel.
 * Biome runs `check --write` on the changed files only (never `biome check --write .`). CI still
 * runs the full `pnpm run check`.
 *
 * A later run in the same checkout skips a check whose inputs have not changed since that check
 * last passed (`.temp/check-changed-cache.json`). Biome still `--write`s files whose contents
 * changed. Pass `--no-cache` to run every planned check.
 *
 * Usage:
 *   pnpm run check:changed                 # run
 *   pnpm run check:changed -- --list       # show what would run, run nothing
 *   pnpm run check:changed -- --base main  # compare against another ref
 *   pnpm run check:changed -- --only biome,types
 *   pnpm run check:changed -- --no-cache   # ignore the last-success cache
 */
import { execFileSync, spawn } from "node:child_process";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import {
  acquireRunLock,
  emptyCache,
  hashFiles,
  loadCache,
  planRunnableChecks,
  recordPassingChecks,
  saveCache,
} from "./check-changed-cache.mjs";

const AGENTS_CLAUDE_CURSOR_RE = /^\.(?:agents|claude|cursor)\//u;
const TSCONFIG_JSON_RE = /(?:^|\/)tsconfig[^/]*\.json$/u;

const ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "../..");
const require = createRequire(import.meta.url);
const IS_WINDOWS = process.platform === "win32";

/**
 * Inputs of the package exports check: any package's source or manifest, and the generator.
 * Source counts because a new module needs a new subpath entry.
 */
const PACKAGE_EXPORTS_INPUT_RE =
  /^(?:packages\/[^/]+\/(?:src\/|package\.json$)|scripts\/pkg\/sync-package-exports\.mjs$)/u;

/**
 * Inputs of the feature registry check: the registry, the env manifest it reads, the wire
 * vocabulary, the two generated files and their generator.
 */
const FEATURE_REGISTRY_INPUT_RE =
  /^(?:packages\/helpers\/src\/(?:features|env)\/|packages\/schemas\/src\/features\/|docs\/deploy\/features\.mdx$|biome\/plugins\/no-feature-env-read\.grit$|scripts\/pkg\/(?:generate-feature-registry|feature-docs-copy)\.mjs$)/u;

const BIOME_FILES = /\.(?:ts|tsx|js|jsx|mjs|cjs|mts|cts|json|jsonc|css|html)$/u;
const CODE_AREAS = /^(?:apps|packages)\//u;

/** Apply safe fixes on the files this diff touched. Never pass `.` with `--write`. */
const BIOME_WRITE_ARGS = [
  "check",
  "--write",
  "--no-errors-on-unmatched",
  "--files-ignore-unknown=true",
];

function biomeBatchArgs(batch) {
  return [...BIOME_WRITE_ARGS, ...batch];
}

/** After a Biome rule change, lint the rest of the tree. Do not write it. */
function biomeWholeProjectCheckArgs() {
  return ["check", "--colors=off", "."];
}

/**
 * Check table. `when` decides from the changed paths whether the check applies. Order is the
 * display order, not the run order: everything runs in parallel.
 *
 * `mutatesDist` marks checks that rebuild package `dist` folders. They run one at a time after the
 * read-only checks, because a parallel typecheck would read a half-deleted `dist` and fail at random.
 *
 * @type {{ mutatesDist?: boolean, name: string, when: (files: string[]) => boolean, command: "biome" | "node" | "pnpm", args: (files: string[], base: string) => string[] }[]}
 */
const CHECKS = [
  {
    args: (files) => [...BIOME_WRITE_ARGS, ...files.filter(isBiomeFile)],
    command: "biome",
    name: "biome",
    when: (files) => files.some((file) => isBiomeFile(file) || isBiomeRuleFile(file)),
  },
  {
    args: (_files, base) => ["scripts/check/check-no-workarounds.mjs", "--worktree", base],
    command: "node",
    name: "stopgap-wording",
    when: () => true,
  },
  {
    args: (_files, base) => ["exec", "turbo", "run", "check:types", `--filter=...[${base}]`],
    command: "pnpm",
    name: "types",
    when: (files) => files.some((file) => CODE_AREAS.test(file) && !file.endsWith(".md")),
  },
  {
    args: () => ["run", "test:check-scripts"],
    command: "pnpm",
    name: "check-script-tests",
    when: (files) =>
      files.some(
        (file) =>
          file.startsWith("design/") ||
          file.startsWith("scripts/check/") ||
          file.startsWith("scripts/dev/") ||
          file.startsWith("scripts/pkg/") ||
          file.startsWith("scripts/release/") ||
          file.startsWith("biome/plugins/") ||
          file.startsWith(".agents/skills/bondery-i18n/scripts/") ||
          file.startsWith("packages/translations/scripts/"),
      ),
  },
  {
    args: () => ["run", "test:sample-data"],
    command: "pnpm",
    name: "sample-data",
    when: (files) =>
      files.some((file) => file.startsWith("packages/tests/") && !file.endsWith("package.json")),
  },
  {
    args: () => ["run", "test:webapp:commands"],
    command: "pnpm",
    name: "command-tests",
    when: (files) => files.some((file) => file.startsWith("apps/webapp/src/lib/commands/")),
  },
  {
    // The importer tests read the corpus through `@bondery/test-fixtures`, so a change to that
    // package can break them just as the API import code can.
    args: () => ["run", "test:importers"],
    command: "pnpm",
    name: "importer-tests",
    when: (files) =>
      files.some(
        (file) =>
          file.startsWith("packages/tests/") ||
          file.startsWith("apps/api/src/routes/import/") ||
          file.startsWith("apps/api/src/domains/import/") ||
          file.startsWith("apps/api/src/lib/integrations/mapy.ts"),
      ),
  },
  {
    args: () => ["run", "check:agent-files"],
    command: "pnpm",
    name: "agent-files",
    when: (files) => files.some((file) => AGENTS_CLAUDE_CURSOR_RE.test(file)),
  },
  {
    args: () => ["run", "check:package-imports"],
    command: "pnpm",
    name: "package-imports",
    when: (files) => files.some((file) => file.endsWith("package.json") || CODE_AREAS.test(file)),
  },
  {
    // Read-only and fast. tsc cannot catch a missing subpath export, so this is the only guard.
    args: () => ["run", "check:package-exports"],
    command: "pnpm",
    name: "package-exports",
    when: (files) => files.some((file) => PACKAGE_EXPORTS_INPUT_RE.test(file)),
  },
  {
    // Compiles `@bondery/helpers` first so it reads the registry as it stands, then compares the
    // generated docs page and Grit rule with the files on disk.
    args: () => ["run", "check:feature-registry"],
    command: "pnpm",
    mutatesDist: true,
    name: "feature-registry",
    when: (files) => files.some((file) => FEATURE_REGISTRY_INPUT_RE.test(file)),
  },
  {
    // Read-only and fast: workflows, actions, and Dockerfiles keep turbo builds on the remote cache.
    args: () => ["run", "check:ci-turbo"],
    command: "pnpm",
    name: "ci-turbo",
    when: (files) =>
      files.some(
        (file) =>
          file.startsWith(".github/") || file.endsWith("/Dockerfile") || file === "package.json",
      ),
  },
  {
    // Offline lockfile coverage. CI uses `--verify` through the dedicated actions-lock job.
    args: () => ["run", "check:actions-lock"],
    command: "pnpm",
    name: "actions-lock",
    when: (files) => files.some((file) => file.startsWith(".github/")),
  },
  {
    args: () => ["run", "check:tsconfig-extends"],
    command: "pnpm",
    name: "tsconfig-extends",
    when: (files) =>
      files.some(
        (file) => TSCONFIG_JSON_RE.test(file) || file.startsWith("packages/typescript-config/"),
      ),
  },
  {
    args: () => ["run", "check:input-safety"],
    command: "pnpm",
    name: "input-safety",
    when: (files) =>
      files.some(
        (file) =>
          file.startsWith("apps/api/src/") ||
          file.startsWith("scripts/check/check-input-safety") ||
          file.startsWith("biome/plugins/"),
      ),
  },
  {
    // Always, because a deleted image is not in the list of changed paths. It takes milliseconds.
    args: (_files, base) => ["scripts/check/check-email-images.mjs", "--base", base],
    command: "node",
    name: "email-images",
    when: () => true,
  },
  {
    args: () => ["run", "test:emails"],
    command: "pnpm",
    name: "email-tests",
    when: (files) => files.some((file) => file.startsWith("packages/emails/")),
  },
  {
    args: () => ["run", "check:diagnostic-messages"],
    command: "pnpm",
    name: "diagnostic-messages",
    when: (files) =>
      files.some((file) => file.startsWith("scripts/check/") || file.startsWith("biome/plugins/")),
  },
  {
    args: () => ["run", "check:docs"],
    command: "pnpm",
    name: "docs",
    when: (files) => files.some((file) => file.startsWith("docs/")),
  },
  {
    args: () => ["run", "check:i18n"],
    command: "pnpm",
    mutatesDist: true,
    name: "i18n",
    when: (files) => files.some((file) => file.startsWith("packages/translations/")),
  },
  {
    args: () => ["run", "check:api-errors"],
    command: "pnpm",
    mutatesDist: true,
    name: "api-errors",
    when: (files) =>
      files.some(
        (file) => file.startsWith("apps/api/src/") || file.startsWith("packages/schemas/src/"),
      ),
  },
  {
    args: () => ["run", "check:openapi"],
    command: "pnpm",
    mutatesDist: true,
    name: "openapi",
    when: (files) =>
      files.some(
        (file) => file.startsWith("apps/api/src/") || file.startsWith("packages/schemas/src/"),
      ),
  },
  {
    args: () => ["run", "env:check"],
    command: "pnpm",
    mutatesDist: true,
    name: "env",
    when: (files) =>
      files.some(
        (file) => file.startsWith("packages/helpers/src/env/") || file.startsWith("scripts/env/"),
      ),
  },
];

function isBiomeFile(file) {
  return BIOME_FILES.test(file);
}

/** Biome config or a GritQL plugin: a change can add errors to files the diff did not touch. */
function isBiomeRuleFile(file) {
  return file === "biome.json" || file.startsWith("biome/plugins/");
}

/** The checks that apply to a set of changed paths. */
function planChecks(files, only = null) {
  return CHECKS.filter((check) => (only ? only.includes(check.name) : check.when(files)));
}

function git(args) {
  return execFileSync("git", args, { cwd: ROOT, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
}

/** Changed paths: committed, staged and unstaged edits against the merge base, plus new files. */
function changedFiles(base) {
  const mergeBase = git(["merge-base", "HEAD", base]).trim();
  const tracked = git(["diff", "--name-only", "--diff-filter=ACMR", mergeBase]);
  const untracked = git(["ls-files", "--others", "--exclude-standard"]);
  return [
    ...new Set(
      `${tracked}\n${untracked}`
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean),
    ),
  ];
}

/** Windows limits a command line to about 32k characters, so file lists run in batches. */
const BATCH_SIZE = 60;

function capture(command, args, { shell = false } = {}) {
  return new Promise((resolve) => {
    let output = "";
    // Only pnpm uses the shell, and only on Windows, where it is a .cmd shim. Its arguments are
    // fixed script names and the git base; file names never go through the shell.
    // nosemgrep: javascript.lang.security.audit.spawn-shell-true.spawn-shell-true
    const child = spawn(command, args, {
      cwd: ROOT,
      env: { ...process.env, FORCE_COLOR: "0", NO_COLOR: "1" },
      shell,
    });
    child.on("error", (error) => {
      resolve({
        code: 1,
        output: `${output}
${error.message}`,
      });
    });
    child.stdout.on("data", (chunk) => {
      output += chunk;
    });
    child.stderr.on("data", (chunk) => {
      output += chunk;
    });
    child.on("close", (code) => {
      resolve({ code: code ?? 1, output });
    });
  });
}

async function runCheck(check, files, base) {
  const started = Date.now();
  let code = 0;
  let output = "";

  if (check.command === "biome") {
    const biome = require.resolve("@biomejs/biome/bin/biome");
    const targets = files.filter(isBiomeFile);
    for (let index = 0; index < targets.length; index += BATCH_SIZE) {
      const batch = targets.slice(index, index + BATCH_SIZE);
      const result = await capture(process.execPath, [biome, ...biomeBatchArgs(batch)]);
      output += result.output;
      code ||= result.code;
    }
    if (files.some(isBiomeRuleFile)) {
      const result = await capture(process.execPath, [biome, ...biomeWholeProjectCheckArgs()]);
      output += result.output;
      code ||= result.code;
    }
  } else if (check.command === "node") {
    ({ code, output } = await capture(process.execPath, check.args(files, base)));
  } else {
    ({ code, output } = await capture(IS_WINDOWS ? "pnpm.cmd" : "pnpm", check.args(files, base), {
      shell: IS_WINDOWS,
    }));
  }

  return { check, code, output, seconds: (Date.now() - started) / 1000 };
}

function argValue(flag) {
  const index = process.argv.indexOf(flag);
  return index === -1 ? null : (process.argv[index + 1] ?? null);
}

function resolveRun(files, plan, mergeBase, useCache) {
  const hashes = hashFiles(ROOT, files);
  const cache = useCache ? loadCache(mergeBase) : emptyCache(mergeBase);
  return {
    cache,
    hashes,
    ...planRunnableChecks({
      cache,
      files,
      hashes,
      isBiomeFile,
      isBiomeRuleFile,
      plan,
    }),
  };
}

function logPlan(files, runnable, skipped) {
  const cached = skipped.length > 0 ? `, ${skipped.length} cached` : "";
  console.log(
    `check:changed: ${files.length} changed file(s), ${runnable.length} check(s)${cached}`,
  );
}

function printList(runnable, skipped, biomeTargets) {
  for (const check of runnable) {
    const extra = check.name === "biome" ? ` (${biomeTargets.length} files)` : "";
    console.log(`  - ${check.name}${extra}`);
  }
  for (const check of skipped) {
    console.log(`  - ${check.name} (cached)`);
  }
}

/**
 * Packages resolve to their compiled `dist` for types and for Node scripts, so a check that runs
 * against an old `dist` reports errors that do not exist (or hides ones that do). Compile every
 * package first. Turbo restores unchanged packages from its cache, so this costs seconds when
 * nothing moved.
 */
const PACKAGE_DIST_CHECK = {
  args: () => ["run", "build:packages"],
  command: "pnpm",
  name: "package-dist",
  when: () => true,
};

async function runRunnableChecks(runnable, files, biomeTargets, base) {
  if (runnable.length > 0) {
    const dist = await runCheck(PACKAGE_DIST_CHECK, files, base);
    if (dist.code !== 0) {
      return [dist];
    }
  }
  const readOnly = runnable.filter((check) => !check.mutatesDist);
  const mutating = runnable.filter((check) => check.mutatesDist);
  const results = await Promise.all(
    readOnly.map((check) => runCheck(check, check.name === "biome" ? biomeTargets : files, base)),
  );
  for (const check of mutating) {
    results.push(await runCheck(check, files, base));
  }
  return results;
}

function printResults(results) {
  const failed = results.filter((result) => result.code !== 0);
  for (const result of results) {
    console.log(
      `  ${result.code === 0 ? "ok  " : "FAIL"} ${result.check.name} (${result.seconds.toFixed(1)}s)`,
    );
  }
  for (const result of failed) {
    const tail = result.output.trim().split("\n").slice(-40).join("\n");
    console.log(`\n--- ${result.check.name} ---\n${tail}`);
  }
  return failed;
}

async function main() {
  const base = argValue("--base") ?? "origin/main";
  const only = argValue("--only")?.split(",") ?? null;
  const useCache = !process.argv.includes("--no-cache");
  const files = changedFiles(base);

  if (files.length === 0) {
    console.log(`check:changed: no changes against ${base}`);
    return;
  }

  const plan = planChecks(files, only);
  const mergeBase = git(["merge-base", "HEAD", base]).trim();

  if (process.argv.includes("--list")) {
    const { biomeTargets, runnable, skipped } = resolveRun(files, plan, mergeBase, useCache);
    logPlan(files, runnable, skipped);
    printList(runnable, skipped, biomeTargets);
    return;
  }

  await acquireRunLock();
  const { biomeFiles, biomeTargets, cache, runnable, skipped } = resolveRun(
    files,
    plan,
    mergeBase,
    useCache,
  );
  logPlan(files, runnable, skipped);
  for (const check of skipped) {
    console.log(`  skip ${check.name} (cached)`);
  }

  const results = await runRunnableChecks(runnable, files, biomeTargets, base);
  const failed = printResults(results);
  saveCache(recordPassingChecks(cache, results, files, hashFiles(ROOT, files), biomeFiles));

  if (failed.length > 0) {
    console.log(
      `\ncheck:changed: ${failed.length} failed. Fix the cause (not the symptom) and re-run \`pnpm run check:changed\`.`,
    );
    process.exitCode = 1;
    return;
  }
  console.log("\ncheck:changed: all checks passed");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}

export {
  BIOME_WRITE_ARGS,
  biomeBatchArgs,
  biomeWholeProjectCheckArgs,
  CHECKS,
  isBiomeFile,
  isBiomeRuleFile,
  planChecks,
};
