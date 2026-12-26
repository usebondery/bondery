/**
 * Format the Bridge Cargo workspace, run its tests, and run strict clippy.
 *
 * On Linux the shell crate needs WebKitGTK headers. When `pkg-config` cannot
 * see `webkit2gtk-4.1` there, this check still tests and lints `bridge-core`
 * and says that only the shell crate was skipped. Other platforms always check
 * the whole workspace.
 *
 * Usage: node scripts/check/check-bridge-rust.mjs
 */
import { spawnSync } from "node:child_process";
import { homedir } from "node:os";
import { delimiter, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repoRoot = join(fileURLToPath(new URL(".", import.meta.url)), "../..");
const tauriDir = join(repoRoot, "apps/bridge/src-tauri");

const CLIPPY_WORKSPACE = [
  "clippy",
  "--workspace",
  "--all-targets",
  "--all-features",
  "--",
  "-D",
  "warnings",
];

const CLIPPY_CORE = [
  "clippy",
  "-p",
  "bridge-core",
  "--all-targets",
  "--all-features",
  "--",
  "-D",
  "warnings",
];

const TEST_WORKSPACE = ["test", "--workspace"];

const TEST_CORE = ["test", "-p", "bridge-core"];

const SHELL_SKIP =
  "Only the shell crate was skipped: pkg-config did not find webkit2gtk-4.1. The tauri crate needs those headers to compile on Linux. Tests and clippy still run on bridge-core.";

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

  const webkit = spawnSync("pkg-config", ["--exists", "webkit2gtk-4.1"], { env });
  const plan = clippyPlan(process.platform, webkit.status === 0);
  if (plan.reason) {
    console.log(plan.reason);
  }
  status ||= run("cargo", plan.testArgs, env);
  status ||= run("cargo", plan.args, env);

  process.exitCode = status;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}

/**
 * The cargo arguments for clippy and the tests.
 *
 * @param {NodeJS.Platform} platform
 * @param {boolean} webkitPresent
 * @returns {{ args: string[], testArgs: string[], reason: string | null }}
 */
export function clippyPlan(platform, webkitPresent) {
  if (platform === "linux" && !webkitPresent) {
    return { args: CLIPPY_CORE, reason: SHELL_SKIP, testArgs: TEST_CORE };
  }
  return { args: CLIPPY_WORKSPACE, reason: null, testArgs: TEST_WORKSPACE };
}
