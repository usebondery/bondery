/**
 * Stop hook for Claude Code and Cursor: do not let an agent finish while `check:changed` fails.
 *
 * One script, two products. Each product's hook config is generated from `.agents/hooks/hooks.json`
 * (see `scripts/dev/sync-agent-files.mjs`).
 *
 *   --product claude  Exit 2 with the summary on stderr. Claude Code keeps working.
 *                     `stop_hook_active` skips a second run so a stuck failure cannot loop.
 *   --product cursor  Print `{ followup_message }` on stdout (exit 0). Cursor submits that as the
 *                     next user message. Cursor caps follow-ups with `loop_limit`.
 *
 * Exit 3 from `check:changed` (skipped because a dev session holds `dist`) is allowed. The hook
 * must not force an agent to kill a developer's running servers.
 */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "../..");
const ALLOWED_CHECK_STATUSES = new Set([0, 3]);
const FIX_LINE = "Fix these before finishing. Re-run `pnpm run check:changed` to confirm.\n";

function parseProduct(argv) {
  const value = argv[argv.indexOf("--product") + 1];
  if (value !== "claude" && value !== "cursor") {
    throw new Error("agent-stop-hook: pass --product claude or --product cursor");
  }
  return value;
}

/** @param {unknown} value */
function asUnknown(value) {
  return value;
}

/** @param {unknown} value */
function asRecord(value) {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return {};
  }
  return /** @type {Record<string, unknown>} */ (value);
}

function readHookInput() {
  try {
    return asRecord(asUnknown(JSON.parse(readFileSync(0, "utf8") || "{}")));
  } catch {
    return {};
  }
}

function runCheckChanged() {
  return spawnSync(process.execPath, ["scripts/check/check-changed.mjs"], {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
}

function failureMessage(check) {
  const summary = `${check.stdout ?? ""}\n${check.stderr ?? ""}`.trim();
  return summary === "" ? FIX_LINE : `${summary}\n${FIX_LINE}`;
}

/**
 * Decide stdout, stderr and exit code for one Stop event. Does not spawn.
 *
 * @param {"claude" | "cursor"} product
 * @param {Record<string, unknown>} input
 * @param {{ status?: number | null, stderr?: string | null, stdout?: string | null }} check
 */
function stopHookResult(product, input, check) {
  if (product === "claude" && input.stop_hook_active) {
    return { exitCode: 0, stderr: "", stdout: "" };
  }
  if (product === "cursor" && input.status && input.status !== "completed") {
    return { exitCode: 0, stderr: "", stdout: "{}\n" };
  }
  if (ALLOWED_CHECK_STATUSES.has(check.status ?? 1)) {
    return { exitCode: 0, stderr: "", stdout: product === "cursor" ? "{}\n" : "" };
  }
  const message = failureMessage(check);
  if (product === "claude") {
    return { exitCode: 2, stderr: message, stdout: "" };
  }
  return { exitCode: 0, stderr: "", stdout: `${JSON.stringify({ followup_message: message })}\n` };
}

function main() {
  let product;
  try {
    product = parseProduct(process.argv);
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
    return;
  }

  const result = stopHookResult(product, readHookInput(), runCheckChanged());
  if (result.stdout) {
    process.stdout.write(result.stdout);
  }
  if (result.stderr) {
    process.stderr.write(result.stderr);
  }
  process.exitCode = result.exitCode;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}

export { parseProduct, stopHookResult };
