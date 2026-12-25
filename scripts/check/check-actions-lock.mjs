/**
 * Fail when GitHub Actions lockfile coverage is incomplete.
 *
 * Workflow YAML keeps version tags. `.github/workflows/actions.lock` holds the
 * commit SHAs. This check runs `gh actions-lock --verify-local`, which is an
 * offline coverage check. CI runs `--verify` through the verify action.
 *
 * Usage: node scripts/check/check-actions-lock.mjs
 *        (pnpm run check:actions-lock)
 */
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { createCheck } from "./check-report.mjs";

const ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "../..");

const INSTALL_GH =
  "Install GitHub CLI from https://cli.github.com/, then run `gh extension install github/gh-actions-lock --pin v0.5.1`.";
const INSTALL_EXTENSION =
  "Install the extension with `gh extension install github/gh-actions-lock --pin v0.5.1`.";
const REFRESH_LOCKFILE =
  "Run `gh actions-lock` after any `uses:` change. Never edit `.github/workflows/actions.lock` by hand.";
const MISSING_EXTENSION_RE = /unknown command|no such command/iu;

/**
 * @param {string[]} args
 * @returns {import("node:child_process").SpawnSyncReturns<string>}
 */
function runGh(args) {
  return spawnSync("gh", args, {
    cwd: ROOT,
    encoding: "utf8",
    windowsHide: true,
  });
}

/**
 * @param {import("node:child_process").SpawnSyncReturns<string>} result
 * @returns {boolean}
 */
function isMissingGh(result) {
  return result.error?.code === "ENOENT";
}

/**
 * @param {import("node:child_process").SpawnSyncReturns<string>} result
 * @returns {boolean}
 */
function isMissingExtension(result) {
  if (isMissingGh(result) || result.status === 0) {
    return false;
  }
  const text = `${result.stdout ?? ""}\n${result.stderr ?? ""}`;
  return MISSING_EXTENSION_RE.test(text);
}

function main() {
  const check = createCheck("check-actions-lock");

  const ghVersion = runGh(["--version"]);
  if (isMissingGh(ghVersion)) {
    check.add(`GitHub CLI \`gh\` is missing. ${INSTALL_GH}`);
    check.ok();
    return;
  }

  const extensionVersion = runGh(["actions-lock", "--version"]);
  if (isMissingGh(extensionVersion)) {
    check.add(`GitHub CLI \`gh\` is missing. ${INSTALL_GH}`);
    check.ok();
    return;
  }
  if (isMissingExtension(extensionVersion) || extensionVersion.status !== 0) {
    check.add(`The \`gh-actions-lock\` extension is missing. ${INSTALL_EXTENSION}`);
    check.ok();
    return;
  }

  const verify = runGh(["actions-lock", "--verify-local"]);
  if (verify.status !== 0) {
    const detail = `${verify.stdout ?? ""}${verify.stderr ?? ""}`.trim();
    check.add(
      detail
        ? `Lockfile coverage failed. ${REFRESH_LOCKFILE}\n${detail}`
        : `Lockfile coverage failed. ${REFRESH_LOCKFILE}`,
    );
  }
  check.ok();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}

export { INSTALL_EXTENSION, INSTALL_GH, isMissingExtension, isMissingGh, REFRESH_LOCKFILE };
