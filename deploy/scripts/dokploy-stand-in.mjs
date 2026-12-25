import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";

/**
 * Test helper: runs a deploy script against a stand-in for the Dokploy API and records each write
 * with the state of the app at that moment.
 *
 * @param {string} script absolute path
 * @param {string[]} args
 * @param {{ composeEnv?: string; env?: Record<string, string>; ignoresAutoDeploy?: boolean; rejects?: string }} [options]
 */
export async function runAgainstDokploy(
  script,
  args,
  { composeEnv = "", env = {}, ignoresAutoDeploy = false, rejects = "" } = {},
) {
  const compose = { autoDeploy: true, env: composeEnv };
  const writes = [];
  const server = createServer(async (request, response) => {
    let body = "";
    for await (const chunk of request) {
      body += chunk;
    }
    const { pathname } = new URL(request.url, "http://localhost");
    if (request.headers["x-api-key"] !== "test-key") {
      response.writeHead(401).end();
      return;
    }
    if (request.method === "POST") {
      const { composeId, ...input } = JSON.parse(body);
      writes.push({ compose: { ...compose }, composeId, input, path: pathname });
      if (pathname === rejects) {
        response.writeHead(500).end("rejected");
        return;
      }
      if (pathname === "/api/compose.update" && !ignoresAutoDeploy) {
        compose.autoDeploy = input.autoDeploy;
      }
      if (pathname === "/api/compose.saveEnvironment") {
        compose.env = input.env;
      }
    }
    response.setHeader("content-type", "application/json");
    response.end(JSON.stringify(compose));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const child = spawn(process.execPath, [script, ...args], {
    env: {
      ...process.env,
      BONDERY_OPS_DOKPLOY_API_KEY: "test-key",
      BONDERY_OPS_DOKPLOY_HOST: `http://127.0.0.1:${server.address().port}`,
      ...env,
    },
  });
  let stderr = "";
  child.stderr.on("data", (chunk) => {
    stderr += chunk;
  });
  const [code] = await once(child, "close");
  server.close();
  return { code, compose, paths: writes.map(({ path }) => path), stderr, writes };
}
