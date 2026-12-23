import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { envPinsVersion, withVersionPin } from "./pin-dokploy-version.mjs";

const DOMAIN_LINE_RE = /^BONDERY_INFRA_API_DOMAIN=api\.usebondery\.com$/mu;
const PIN_LINE_RE = /^BONDERY_INFRA_VERSION=1\.11\.5$/mu;
const PIN_KEY_RE = /BONDERY_INFRA_VERSION/gu;
const NEVER_RC_RE = /never an RC/u;
const AUTODEPLOY_RE = /Autodeploy off/u;
const SCRIPT = fileURLToPath(new URL("./pin-dokploy-version.mjs", import.meta.url));

/**
 * Runs the script against a stand-in for the Dokploy API and records each write.
 *
 * @param {{ ignoresAutoDeploy?: boolean }} [options]
 */
async function runPin({ ignoresAutoDeploy = false } = {}) {
  const compose = { autoDeploy: true, env: "A=b\nBONDERY_INFRA_VERSION=1.12.0" };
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
      writes.push([pathname, composeId, { ...compose }]);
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
  const child = spawn(process.execPath, [SCRIPT, "--version", "1.12.1"], {
    env: {
      ...process.env,
      BONDERY_OPS_DOKPLOY_API_KEY: "test-key",
      BONDERY_OPS_DOKPLOY_HOST: `http://127.0.0.1:${server.address().port}`,
      BONDERY_OPS_DOKPLOY_SERVICES_COMPOSE_ID: "prod-id",
    },
  });
  let stderr = "";
  child.stderr.on("data", (chunk) => {
    stderr += chunk;
  });
  const [code] = await once(child, "close");
  server.close();
  return { code, paths: writes.map(([path]) => path), stderr, writes };
}

describe("pin-dokploy-version", () => {
  it("turns Autodeploy off and pins the version before it starts the deploy", async () => {
    const { code, paths, stderr, writes } = await runPin();
    assert.equal(code, 0, stderr);
    assert.deepEqual(paths, [
      "/api/compose.update",
      "/api/compose.saveEnvironment",
      "/api/compose.deploy",
    ]);
    assert.ok(writes.every(([, composeId]) => composeId === "prod-id"));
    const [, , atDeploy] = writes.at(-1);
    assert.equal(atDeploy.autoDeploy, false);
    assert.ok(envPinsVersion(atDeploy.env, "1.12.1"));
  });

  it("does not deploy when Autodeploy stays on", async () => {
    const { code, paths, stderr } = await runPin({ ignoresAutoDeploy: true });
    assert.equal(code, 1);
    assert.match(stderr, AUTODEPLOY_RE);
    assert.deepEqual(paths, ["/api/compose.update"]);
  });
});

describe("withVersionPin", () => {
  it("adds the pin and keeps the other keys", () => {
    const env = withVersionPin("BONDERY_INFRA_API_DOMAIN=api.usebondery.com", "1.11.5");
    assert.match(env, DOMAIN_LINE_RE);
    assert.match(env, PIN_LINE_RE);
  });

  it("replaces an older pin", () => {
    const env = withVersionPin("BONDERY_INFRA_VERSION=1.11.2\nA=b", "1.11.5");
    assert.equal(env.match(PIN_KEY_RE)?.length, 1);
    assert.ok(envPinsVersion(env, "1.11.5"));
    assert.ok(!envPinsVersion(env, "1.11.2"));
  });

  it("handles a compose app with no env", () => {
    assert.ok(envPinsVersion(withVersionPin(null, "1.11.5"), "1.11.5"));
  });

  it("refuses a release candidate or a floating tag", () => {
    assert.throws(() => withVersionPin("", "1.11.5-rc.1"), NEVER_RC_RE);
    assert.throws(() => withVersionPin("", "production"), NEVER_RC_RE);
    assert.throws(() => withVersionPin("", "v1.11.5"), NEVER_RC_RE);
  });
});
