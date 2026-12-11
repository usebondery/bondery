/**
 * Run the steps of a package build or compile and print one result line.
 *
 * Usage, from a package directory:
 *   node ../../scripts/pkg/build-package.mjs @bondery/branding -- <script> [args] -- tsc -- <script> [args]
 *
 * Each step after `--` is a Node script path with its arguments, or the word `tsc` for the
 * package's TypeScript compiler. Steps run in order and stop at the first failure. Their output
 * is held back: a green build prints `✓ Built @bondery/branding (1.4s)`, and a failed one prints
 * the cross, the failing step and everything that step wrote.
 *
 * This script stands alone on purpose. It runs while `@bondery/helpers` is being rebuilt, so it
 * cannot import the boot reporter from that package. The look matches the reporter: a green
 * check mark, a red cross, the elapsed time, and color only where a terminal shows it.
 */
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";

const SEPARATOR = "--";
const MS_PER_SECOND = 1000;
const MAX_BUFFER_BYTES = 64 * 1024 * 1024;

const RESET = "\x1b[0m";
const GREEN = "\x1b[32m";
const RED = "\x1b[31m";

/** Color when a terminal shows it: a TTY or FORCE_COLOR, never with NO_COLOR or FORCE_COLOR=0. */
function colorEnabled() {
  if (process.env.NO_COLOR !== undefined || process.env.FORCE_COLOR === "0") {
    return false;
  }
  const forced = process.env.FORCE_COLOR;
  return Boolean(process.stdout.isTTY) || (forced !== undefined && forced !== "");
}

function paint(code, text) {
  return colorEnabled() ? `${code}${text}${RESET}` : text;
}

function formatElapsed(ms) {
  return ms < MS_PER_SECOND ? `${ms}ms` : `${(ms / MS_PER_SECOND).toFixed(1)}s`;
}

/** Split `a b -- c d -- e` into `[["a","b"],["c","d"],["e"]]`. */
function splitSteps(args) {
  const steps = [[]];
  for (const arg of args) {
    if (arg === SEPARATOR) {
      steps.push([]);
    } else {
      steps.at(-1).push(arg);
    }
  }
  return steps.filter((step) => step.length > 0);
}

/**
 * Path of the TypeScript compiler entry the package resolves, the same copy its own
 * `node_modules/.bin/tsc` points to. The package's `exports` map hides `bin/tsc`, so the path
 * comes from `package.json` and its `bin` field.
 */
function resolveTscEntry() {
  const require = createRequire(resolve(process.cwd(), "package.json"));
  const manifestPath = require.resolve("typescript/package.json");
  const { bin } = require(manifestPath);
  return resolve(dirname(manifestPath), typeof bin === "string" ? bin : bin.tsc);
}

/**
 * Run one step with Node, never through a shell. `tsc` runs TypeScript's own entry script and
 * takes no arguments.
 */
function runStep(step) {
  const options = { encoding: "utf8", maxBuffer: MAX_BUFFER_BYTES, stdio: "pipe" };
  if (step[0] === "tsc" && step.length === 1) {
    return spawnSync(process.execPath, [resolveTscEntry()], options);
  }
  return spawnSync(process.execPath, step, options);
}

function main() {
  const [label, ...rest] = process.argv.slice(2);
  if (label === undefined || rest.length === 0) {
    process.stderr.write("Usage: build-package.mjs <label> -- <step> [-- <step> ...]\n");
    return 1;
  }

  const startedAt = Date.now();
  for (const step of splitSteps(rest)) {
    const result = runStep(step);
    if (result.error === undefined && result.status === 0) {
      continue;
    }
    const reason = result.error?.message ?? `exit code ${result.status}`;
    process.stderr.write(`${paint(RED, "✗")} Building ${label}: ${step.join(" ")} (${reason})\n`);
    process.stderr.write(`${result.stdout ?? ""}${result.stderr ?? ""}`);
    return result.status ?? 1;
  }

  process.stdout.write(
    `${paint(GREEN, "✓")} Built ${label} (${formatElapsed(Date.now() - startedAt)})\n`,
  );
  return 0;
}

process.exitCode = main();
