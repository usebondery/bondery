#!/usr/bin/env node
/**
 * Write and check the description of a release pull request.
 *
 *   draft  Print the matching template, filled with every pull request merged since the previous
 *          version tag, the risks found in the changed files, and the open beta tests.
 *          The summary, the risk details and the test steps stay yours to write.
 *   check  Fail when a merged pull request is missing from the description, or when the cut
 *          changes more than version numbers. CI runs it.
 *
 * Usage (from the repo root):
 *   node .agents/skills/bondery-release/scripts/release-pr.mjs draft --version X.Y.Z[-rc.N]
 *   node .agents/skills/bondery-release/scripts/release-pr.mjs check --pr N
 *
 * Prerequisites: Node 20 or newer, `git fetch origin main --tags`, and `gh` with read access.
 * Both commands only read. Exit codes: 0 done, 1 refused or problems found, 2 usage error.
 */

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import {
  checkRelease,
  draftCandidate,
  draftProduction,
  isCandidate,
  isReleaseVersion,
  pullRequestOf,
  releaseVersionOf,
} from "./release-pr-plan.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");
const MAIN = "origin/main";
const MIGRATION_SUFFIX = "/migration.sql";
const USAGE = `Usage:
  release-pr.mjs draft --version X.Y.Z[-rc.N]
  release-pr.mjs check --pr N`;

/**
 * @param {string} command
 * @param {string[]} args
 */
function run(command, args) {
  return execFileSync(command, args, { cwd: root, encoding: "utf8", maxBuffer: 1e8 });
}

/** @param {string} output */
const linesOf = (output) => output.split("\n").filter(Boolean);

/** @param {string[]} [extra] */
function latestTag(extra = []) {
  return run("git", [
    "describe",
    "--tags",
    "--abbrev=0",
    "--match",
    "v[0-9]*",
    ...extra,
    MAIN,
  ]).trim();
}

/** @param {number} number */
function pullRequestBody(number) {
  return JSON.parse(run("gh", ["pr", "view", String(number), "--json", "body"])).body;
}

/**
 * @param {string} since
 * @param {{ details?: boolean }} [options]
 */
function loadCommits(since, { details = false } = {}) {
  return linesOf(
    run("git", ["log", "--first-parent", "--format=%H%x09%s", `${since}..${MAIN}`]),
  ).map((line) => {
    const [sha = "", subject = ""] = line.split("\t");
    if (!details) {
      return { files: [], sha, subject };
    }
    const files = linesOf(run("git", ["diff", "--name-only", `${sha}^`, sha])).map((path) => ({
      path,
      text: path.endsWith(MIGRATION_SUFFIX) ? readAt(sha, path) : "",
    }));
    const number = pullRequestOf(subject);
    return { body: number === null ? "" : pullRequestBody(number), files, sha, subject };
  });
}

/**
 * The text of a file at a commit. Empty when the commit deleted it.
 *
 * @param {string} sha
 * @param {string} path
 */
function readAt(sha, path) {
  return run("git", ["ls-tree", "--name-only", sha, path]) === ""
    ? ""
    : run("git", ["show", `${sha}:${path}`]);
}

/** A cut names other changes and is not one itself. */
const isNotCut = (commit) => releaseVersionOf(commit.subject) === null;

/**
 * The descriptions of the RC pull requests of this version, newest first.
 *
 * @param {string} version
 */
function earlierCandidateBodies(version) {
  const [base] = version.split("-");
  return loadCommits(latestTag(["--exclude", "*-rc.*"]))
    .filter(({ subject }) => {
      const cut = releaseVersionOf(subject);
      return cut !== null && cut !== version && cut.startsWith(`${base}-rc.`);
    })
    .map(({ subject }) => pullRequestOf(subject))
    .filter((number) => number !== null)
    .map(pullRequestBody);
}

/** @param {string} version */
function draft(version) {
  const name = isCandidate(version) ? "release-candidate.md" : "production-release.md";
  const previousTag = latestTag();
  const input = {
    commits: loadCommits(previousTag, { details: true }).filter(isNotCut),
    earlierBodies: earlierCandidateBodies(version),
    previousTag,
    template: readFileSync(join(root, ".github/PULL_REQUEST_TEMPLATE", name), "utf8").replaceAll(
      "\r\n",
      "\n",
    ),
  };
  return isCandidate(version) ? draftCandidate(input) : draftProduction(input);
}

/** Added lines of each changed file. */
function loadChanges() {
  const base = run("git", ["merge-base", MAIN, "HEAD"]).trim();
  return linesOf(run("git", ["diff", "--name-only", base, "HEAD"])).map((path) => ({
    lines: linesOf(run("git", ["diff", "--unified=0", base, "HEAD", "--", path]))
      .filter((line) => line.startsWith("+") && !line.startsWith("+++"))
      .map((line) => line.slice(1)),
    path,
  }));
}

/** @param {string} number */
function check(number) {
  // Read live, not from the event: a rerun after an edit must see the new description.
  const { body, title } = JSON.parse(run("gh", ["pr", "view", number, "--json", "body,title"]));
  const version = releaseVersionOf(title);
  if (version === null) {
    console.log("Not a release pull request. The title does not start with `chore: cut X.Y.Z`.");
    return 0;
  }
  const problems = checkRelease({
    body,
    changes: loadChanges(),
    commits: loadCommits(latestTag()).filter(isNotCut),
    version,
  });
  for (const problem of problems) {
    console.error(`release-pr: ${problem}`);
  }
  if (problems.length > 0) {
    console.error("release-pr: after you edit the description, rerun this job.");
    return 1;
  }
  console.log(`release-pr: the description of ${version} is complete.`);
  return 0;
}

function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { pr: { type: "string" }, version: { type: "string" } },
  });
  const [command] = positionals;
  if (command === "draft" && values.version && isReleaseVersion(values.version)) {
    process.stdout.write(draft(values.version));
    return 0;
  }
  if (command === "check" && Number(values.pr) > 0) {
    return check(String(values.pr));
  }
  console.error(USAGE);
  return 2;
}

process.exitCode = main();
