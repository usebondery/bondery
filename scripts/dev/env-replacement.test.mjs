/** A value written into an env file keeps `$&`, `$$` and the other replacement patterns. */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { planeMcpEnvPath, seedPlaneMcpEnv } from "./plane-mcp-env.mjs";

const VALUE = "a$&b$$c$`d$'e$1";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
/** The root has no `tsx`, so the loader comes from a package that declares it. */
const tsxLoader = createRequire(join(repoRoot, "packages", "helpers", "package.json")).resolve(
  "tsx",
);
const upsertModule = pathToFileURL(join(repoRoot, "scripts", "env", "env-upsert.ts")).href;

let root;

before(() => {
  root = mkdtempSync(join(tmpdir(), "env-replacement-"));
});

after(() => {
  rmSync(root, { force: true, recursive: true });
});

describe("env files", () => {
  it("upserts a value with replacement patterns unchanged", () => {
    const path = join(root, "upsert.env");
    writeFileSync(path, "A=1\nKEY=old\nZ=2\n");
    const result = spawnSync(
      process.execPath,
      [
        "--import",
        pathToFileURL(tsxLoader).href,
        "--input-type=module",
        "--eval",
        `import { upsertEnvAssignments } from ${JSON.stringify(upsertModule)};
         upsertEnvAssignments(process.argv[1], { KEY: process.argv[2] });`,
        path,
        VALUE,
      ],
      { cwd: repoRoot, encoding: "utf8" },
    );
    assert.equal(result.status, 0, result.stderr);
    assert.equal(readFileSync(path, "utf8"), `A=1\nKEY="${VALUE}"\nZ=2\n`);
  });

  it("migrates a Plane key with replacement patterns unchanged", () => {
    const example = join(root, ".agents", "mcp", "plane.env.local.example");
    mkdirSync(dirname(example), { recursive: true });
    writeFileSync(example, "PLANE_API_KEY=\nPLANE_WORKSPACE_SLUG=\n");
    writeFileSync(join(root, ".env.local"), `PLANE_API_KEY=${VALUE}\nPLANE_WORKSPACE_SLUG=team\n`);
    seedPlaneMcpEnv(root, null);
    assert.equal(
      readFileSync(planeMcpEnvPath(root), "utf8"),
      `PLANE_API_KEY=${VALUE}\nPLANE_WORKSPACE_SLUG=team\n`,
    );
  });
});
