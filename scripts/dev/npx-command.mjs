import { dirname, join } from "node:path";

/**
 * The command that runs `npx <args>` without a shell. On Windows `npx` is a .cmd shim, which
 * only a shell can start, and a shell would interpret the arguments. The shim just runs npm's
 * npx-cli.js with Node, so run that file directly.
 *
 * @param {string[]} args
 * @returns {{ command: string; args: string[] }}
 */
export function npxCommand(
  args,
  { platform = process.platform, execPath = process.execPath } = {},
) {
  if (platform !== "win32") {
    return { args, command: "npx" };
  }
  const npxCli = join(dirname(execPath), "node_modules", "npm", "bin", "npx-cli.js");
  return { args: [npxCli, ...args], command: execPath };
}
