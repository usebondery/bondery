import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { runAgainstDokploy } from "./dokploy-stand-in.mjs";

const SCRIPT = fileURLToPath(new URL("./deploy-dokploy-app.mjs", import.meta.url));
const TARGET_RE = /--target must be one of/u;
const AUTODEPLOY_RE = /Autodeploy off/u;
const DEPLOY_FAILED_RE = /compose\.deploy failed \(500\)/u;
const MISSING_KEY_RE = /BONDERY_OPS_DOKPLOY_OPS_COMPOSE_ID/u;

const env = {
  BONDERY_OPS_DOKPLOY_OPS_COMPOSE_ID: "website-id",
  BONDERY_OPS_DOKPLOY_SERVICES_COMPOSE_ID: "prod-id",
  BONDERY_OPS_DOKPLOY_STAGING_SERVICES_COMPOSE_ID: "beta-id",
  BONDERY_OPS_DOKPLOY_STAGING_WEBSITE_COMPOSE_ID: "beta-website-id",
};

describe("deploy-dokploy-app", () => {
  for (const [target, id] of [
    ["website", "website-id"],
    ["website-beta", "beta-website-id"],
    ["services-beta", "beta-id"],
  ]) {
    it(`turns Autodeploy off on ${target}, then deploys that app only`, async () => {
      const args = ["--target", target, "--title", "CI abc1234"];
      const { code, paths, stderr, writes } = await runAgainstDokploy(SCRIPT, args, { env });
      assert.equal(code, 0, stderr);
      assert.deepEqual(paths, ["/api/compose.update", "/api/compose.deploy"]);
      assert.ok(writes.every(({ composeId }) => composeId === id));
      const deploy = writes.at(-1);
      assert.equal(deploy.compose.autoDeploy, false);
      assert.deepEqual(deploy.input, { title: "CI abc1234" });
    });
  }

  for (const target of ["services", "plausible", ""]) {
    it(`refuses the target "${target}" and calls nothing`, async () => {
      const args = ["--target", target];
      const { code, paths, stderr } = await runAgainstDokploy(SCRIPT, args, { env });
      assert.equal(code, 1);
      assert.match(stderr, TARGET_RE);
      assert.deepEqual(paths, []);
    });
  }

  it("does not deploy when Autodeploy stays on", async () => {
    const options = { env, ignoresAutoDeploy: true };
    const { code, paths, stderr } = await runAgainstDokploy(
      SCRIPT,
      ["--target", "website"],
      options,
    );
    assert.equal(code, 1);
    assert.match(stderr, AUTODEPLOY_RE);
    assert.deepEqual(paths, ["/api/compose.update"]);
  });

  it("fails the job when Dokploy rejects the deploy", async () => {
    const options = { env, rejects: "/api/compose.deploy" };
    const { code, stderr } = await runAgainstDokploy(SCRIPT, ["--target", "website"], options);
    assert.equal(code, 1);
    assert.match(stderr, DEPLOY_FAILED_RE);
  });

  it("fails the job when the compose id is missing", async () => {
    const options = { env: { BONDERY_OPS_DOKPLOY_OPS_COMPOSE_ID: "" } };
    const { code, paths, stderr } = await runAgainstDokploy(
      SCRIPT,
      ["--target", "website"],
      options,
    );
    assert.equal(code, 1);
    assert.match(stderr, MISSING_KEY_RE);
    assert.deepEqual(paths, []);
  });
});
