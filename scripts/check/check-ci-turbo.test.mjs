import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { findViolations } from "./check-ci-turbo.mjs";
import { ALLOW_MARKER } from "./check-no-workarounds.mjs";

const PIN_RE = /Pin an exact version/u;
const LITERAL_RE = /literal turbo version/u;
const PNPM_RE = /pnpm builds workspace packages/u;
const GITHUB_RE = /live in Infisical production/u;
const ID_TOKEN_RE = /job `build` .*id-token: write/u;

/**
 * @param {string} path
 * @param {string} text
 * @param {string} [rootTurboVersion]
 */
function check(path, text, rootTurboVersion = "2.11.14") {
  return findViolations({ files: [{ path, text }], rootTurboVersion });
}

describe("check-ci-turbo", () => {
  it("requires an exact turbo pin", () => {
    assert.deepEqual(check("apps/api/Dockerfile", "", "2.11.14"), []);
    assert.match(check("apps/api/Dockerfile", "", "^2.11.14").join("\n"), PIN_RE);
  });

  it("rejects a literal turbo version and accepts the package.json lookup", () => {
    assert.match(
      check("apps/api/Dockerfile", "RUN pnx turbo@2.10.12 prune api --docker").join("\n"),
      LITERAL_RE,
    );
    const lookup = `RUN pnx "turbo@$(node -p 'require("./package.json").devDependencies.turbo')" prune api --docker`;
    assert.deepEqual(check("apps/api/Dockerfile", lookup), []);
  });

  it("rejects pnpm package builds and accepts turbo builds", () => {
    for (const line of [
      'RUN pnpm -r --filter "api^..." run build',
      "        run: pnpm --filter @bondery/helpers run build",
      "        run: pnpm --filter=@bondery/helpers build",
      "RUN pnpm --recursive run build",
    ]) {
      assert.match(check("apps/api/Dockerfile", line).join("\n"), PNPM_RE, line);
    }
    for (const line of [
      "RUN pnpm exec turbo run build --filter=api",
      'RUN pnpm -r --filter-prod "api..." exec node /app/scripts/pkg/stage-package-files.mjs /app /stage',
      "        run: pnpm --filter website run test:proxy",
    ]) {
      assert.deepEqual(check("apps/api/Dockerfile", line), [], line);
    }
  });

  it("rejects GitHub-held turbo credentials", () => {
    const expression = ["${{", "secrets.BONDERY_OPS_TURBO_TOKEN", "}}"].join(" ");
    const workflow = `jobs:\n  a:\n    env:\n      TURBO_TOKEN: ${expression}\n`;
    assert.match(check(".github/workflows/a.yml", workflow).join("\n"), GITHUB_RE);
  });

  it("requires id-token: write on jobs that use the cache action", () => {
    const step = "    steps:\n      - uses: ./.github/actions/shared/turbo-remote-cache\n";
    const missing = `jobs:\n  build:\n    runs-on: ubuntu-latest\n    permissions:\n      contents: read\n${step}`;
    assert.match(check(".github/workflows/a.yml", missing).join("\n"), ID_TOKEN_RE);

    const onJob = `jobs:\n  build:\n    runs-on: ubuntu-latest\n    permissions:\n      contents: read\n      id-token: write\n${step}`;
    assert.deepEqual(check(".github/workflows/a.yml", onJob), []);

    const onWorkflow = `permissions:\n  id-token: write\njobs:\n  build:\n    runs-on: ubuntu-latest\n${step}`;
    assert.deepEqual(check(".github/workflows/a.yml", onWorkflow), []);

    // A job's own permissions replace the workflow's.
    const overridden = `permissions:\n  id-token: write\njobs:\n  build:\n    runs-on: ubuntu-latest\n    permissions:\n      contents: read\n${step}`;
    assert.match(check(".github/workflows/a.yml", overridden).join("\n"), ID_TOKEN_RE);
  });

  it("skips a line with the tracked exception marker", () => {
    const line = "RUN pnx turbo@2.10.12 prune api --docker # allow-workaround(#1)";
    assert.match(line, ALLOW_MARKER);
    assert.deepEqual(check("apps/api/Dockerfile", line), []);
  });
});
