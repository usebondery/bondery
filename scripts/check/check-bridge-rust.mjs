/**
 * Format the Bridge Cargo workspace and test `bridge-core`.
 *
 * Clippy on the shell crate needs WebKitGTK headers. When `pkg-config` cannot
 * see `webkit2gtk-4.1`, this check says so and still runs fmt and the core tests.
 *
 * Usage: node scripts/check/check-bridge-rust.mjs
 */
import { spawnSync } from "node:child_process";
import { homedir } from "node:os";
import { delimiter, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repoRoot = join(fileURLToPath(new URL(".", import.meta.url)), "../..");
const tauriDir = join(repoRoot, "apps/bridge/src-tauri");

const CLIPPY_SKIP =
  "clippy on the shell crate was skipped because pkg-config did not find webkit2gtk-4.1. The tauri crate needs those headers to compile on Linux.";

/**
 * @param {string} command
 * @param {string[]} args
 * @param {NodeJS.ProcessEnv} env
 * @returns {number}
 */
function run(command, args, env) {
  const result = spawnSync(command, args, { cwd: tauriDir, env, stdio: "inherit" });
  return result.status ?? 1;
}

function main() {
  const cargoBin = join(homedir(), ".cargo", "bin");
  const pathKey = process.platform === "win32" ? "Path" : "PATH";
  const env = {
    ...process.env,
    [pathKey]: `${cargoBin}${delimiter}${process.env[pathKey] ?? ""}`,
  };

  let status = 0;
  status ||= run("cargo", ["fmt", "--check"], env);
  status ||= run("cargo", ["test", "-p", "bridge-core"], env);

  const webkit = spawnSync("pkg-config", ["--exists", "webkit2gtk-4.1"], { env });
  const plan = clippyPlan(webkit.status === 0);
  if (plan.run) {
    status ||= run("cargo", ["clippy", "--workspace", "--", "-D", "warnings"], env);
  } else if (plan.reason) {
    console.log(plan.reason);
  }

  process.exitCode = status;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}

/**
 * @param {boolean} webkitPresent
 * @returns {{ reason: string | null, run: boolean }}
 */
export function clippyPlan(webkitPresent) {
  if (webkitPresent) {
    return { reason: null, run: true };
  }
  return { reason: CLIPPY_SKIP, run: false };
}
