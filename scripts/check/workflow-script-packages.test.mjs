/**
 * A workflow job that runs a script from this repository must install packages first, when the
 * script needs one. A pull request does not run the release workflows, so without this test a new
 * import in a script is found only during a release.
 */
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { isBuiltin } from "node:module";
import { dirname, join, resolve } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const WORKFLOWS = join(ROOT, ".github/workflows");
const SCRIPT_RUN_RE = /\bnode\s+(?<script>[\w./-]+\.mjs)/gu;
const IMPORT_RE = /^\s*(?:import|export)\s(?:[^"';]*?\sfrom\s+)?["'](?<source>[^"']+)["']/gmu;
const INSTALL_RE = /\bpnpm (?:ci|install)\b/u;

/** The first package that a script or one of its local imports needs, or `null`. */
function neededPackage(file, seen = new Set()) {
  if (seen.has(file) || !existsSync(file)) {
    return null;
  }
  seen.add(file);
  for (const { groups } of readFileSync(file, "utf8").matchAll(IMPORT_RE)) {
    const { source } = groups;
    const found = source.startsWith(".")
      ? neededPackage(resolve(dirname(file), source), seen)
      : !isBuiltin(source) && source;
    if (found) {
      return found;
    }
  }
  return null;
}

/** Every step that runs a script before its job installed the packages of the script. */
function findProblems(workflow, name) {
  const problems = [];
  for (const [job, { steps = [] }] of Object.entries(workflow.jobs ?? {})) {
    let installed = false;
    for (const step of steps) {
      const run = step.run ?? "";
      installed ||= INSTALL_RE.test(run) || (step.uses ?? "").includes("/setup-pnpm");
      for (const { groups } of installed ? [] : run.matchAll(SCRIPT_RUN_RE)) {
        const needed = neededPackage(join(ROOT, groups.script));
        if (needed) {
          problems.push(`${name} > ${job}: ${groups.script} needs "${needed}"`);
        }
      }
    }
  }
  return problems;
}

describe("workflow scripts and their packages", () => {
  const script = { run: "node scripts/check/smoke-website.mjs --base x" };

  it("finds a script that runs without its packages", () => {
    const problems = findProblems({ jobs: { smoke: { steps: [script] } } }, "a.yml");
    assert.deepEqual(problems, ['a.yml > smoke: scripts/check/smoke-website.mjs needs "cheerio"']);
  });

  it("accepts the script after an install", () => {
    const setup = { uses: "$/.github/actions/shared/setup-pnpm" };
    assert.deepEqual(findProblems({ jobs: { smoke: { steps: [setup, script] } } }, "a.yml"), []);
  });

  it("holds for every workflow of this repository", () => {
    const files = readdirSync(WORKFLOWS).filter((file) => file.endsWith(".yml"));
    const problems = files.flatMap((file) =>
      findProblems(parse(readFileSync(join(WORKFLOWS, file), "utf8")), file),
    );
    assert.deepEqual(problems, []);
  });
});
