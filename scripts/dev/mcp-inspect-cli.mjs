import { spawn } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { resolveMcpInspectorClientMetadataUrl } from "./mcp-inspector-cimd-url.mjs";
import { MCP_INSPECTOR_API_URL, mcpInspectorWebProcessEnv } from "./mcp-inspector-env.mjs";
import { npxCommand } from "./npx-command.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const userArgs = process.argv.slice(2);
const clientMetadataUrl = await resolveMcpInspectorClientMetadataUrl();

console.info(`MCP Inspector CIMD: ${clientMetadataUrl}`);
console.info(`MCP Inspector API: ${MCP_INSPECTOR_API_URL}`);

const npx = npxCommand([
  "--yes",
  "@modelcontextprotocol/inspector",
  "--cli",
  "--transport",
  "http",
  "--server-url",
  MCP_INSPECTOR_API_URL,
  "--protocol-era",
  "modern",
  "--client-metadata-url",
  clientMetadataUrl,
  "--use-stored-auth",
  ...userArgs,
]);
const child = spawn(npx.command, npx.args, {
  cwd: root,
  env: mcpInspectorWebProcessEnv(),
  stdio: "inherit",
  windowsHide: true,
});

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exitCode = code ?? 0;
});
