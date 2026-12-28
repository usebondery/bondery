import { existsSync } from "node:fs";
import { delimiter, dirname, join } from "node:path";

/** Node beside Cursor Agent has no npm. PATH still has a Node that does. */
function findWindowsNpxCli(execPath) {
  const besideNode = join(dirname(execPath), "node_modules", "npm", "bin", "npx-cli.js");
  if (existsSync(besideNode)) {
    return besideNode;
  }
  for (const dir of (process.env.PATH ?? "").split(delimiter)) {
    const inDir = join(dir, "node_modules", "npm", "bin", "npx-cli.js");
    if (existsSync(inDir)) {
      return inDir;
    }
  }
  return besideNode;
}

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
  const npxCli = findWindowsNpxCli(execPath);
  return { args: [npxCli, ...args], command: execPath };
}
