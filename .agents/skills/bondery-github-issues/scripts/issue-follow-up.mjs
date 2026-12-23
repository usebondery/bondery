#!/usr/bin/env node
/**
 * Plan and optionally post GitHub issue follow-ups after an RC or production release.
 *
 * Usage (from the repo root):
 *   node .agents/skills/bondery-github-issues/scripts/issue-follow-up.mjs \
 *     --stage rc --version 1.9.0-rc.1 --fixture path/to/fixture.json
 *   node .agents/skills/bondery-github-issues/scripts/issue-follow-up.mjs \
 *     --stage production --version 1.9.0 --fixture path/to/fixture.json
 *   node .agents/skills/bondery-github-issues/scripts/issue-follow-up.mjs \
 *     --stage production --version 1.9.0 --fixture path/to/fixture.json --post --issue 12
 *
 * Without --fixture: reads `Refs #N` from `git log <previous>..<current>` and loads issues via `gh`.
 * Exit codes: 0 done, 1 refused, 2 usage error.
 */

import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs as nodeParseArgs } from "node:util";

import { collectIssueNumbers, IssueFollowUpError, run } from "./issue-follow-up-plan.mjs";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const defaultRepoRoot = resolve(scriptDir, "../../../..");
const PRODUCTION_TAG_RE = /^v(?<major>\d+)\.(?<minor>\d+)\.(?<patch>\d+)$/u;

/**
 * @param {string} path
 */
function readFixture(path) {
  const raw = readFileSync(resolve(path), "utf8");
  return parseFixture(JSON.parse(raw));
}

/**
 * @param {unknown} value
 * @returns {{ commits: string[]; issues: Issue[] }}
 */
function parseFixture(value) {
  if (
    typeof value !== "object" ||
    value === null ||
    !("commits" in value) ||
    !("issues" in value)
  ) {
    throw new IssueFollowUpError("Fixture must include commits and issues arrays.");
  }
  const { commits, issues } = /** @type {{ commits: unknown; issues: unknown }} */ (value);
  if (!Array.isArray(commits) || !Array.isArray(issues)) {
    throw new IssueFollowUpError("Fixture must include commits and issues arrays.");
  }
  return {
    commits: commits.filter((item) => typeof item === "string"),
    issues: issues.filter(isIssue),
  };
}

/**
 * @param {unknown} value
 * @returns {value is Issue}
 */
function isIssue(value) {
  return (
    typeof value === "object" &&
    value !== null &&
    "number" in value &&
    typeof value.number === "number" &&
    "state" in value &&
    typeof value.state === "string" &&
    "authorLogin" in value &&
    typeof value.authorLogin === "string" &&
    "labels" in value &&
    Array.isArray(value.labels) &&
    "comments" in value &&
    Array.isArray(value.comments)
  );
}

/**
 * @param {string} root
 * @param {string} version
 * @returns {string}
 */
function latestPreviousProductionTag(root, version) {
  const output = execFileSync("git", ["tag", "-l", "v*", "--sort=-v:refname"], {
    cwd: root,
    encoding: "utf8",
  });
  const currentTag = `v${version}`;
  const tags = output
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && PRODUCTION_TAG_RE.test(line) && line !== currentTag);

  const [first] = tags;
  if (first === undefined) {
    throw new IssueFollowUpError("No previous production tag found.");
  }
  return first;
}

/**
 * @param {string} root
 * @param {string} previous
 * @param {string} current
 * @returns {string[]}
 */
function loadCommitsFromGit(root, previous, current) {
  const output = execFileSync(
    "git",
    ["log", `${previous}..${current}`, "--pretty=format:%s%n%n%b%n----COMMIT----"],
    { cwd: root, encoding: "utf8" },
  );
  return output
    .split("----COMMIT----")
    .map((chunk) => chunk.trim())
    .filter((chunk) => chunk.length > 0);
}

/**
 * @param {unknown} labels
 * @returns {string[]}
 */
function labelNames(labels) {
  if (!Array.isArray(labels)) {
    return [];
  }
  const names = [];
  for (const entry of labels) {
    if (typeof entry === "string" && entry.length > 0) {
      names.push(entry);
      continue;
    }
    if (typeof entry === "object" && entry !== null && "name" in entry) {
      const { name } = /** @type {{ name?: unknown }} */ (entry);
      if (typeof name === "string" && name.length > 0) {
        names.push(name);
      }
    }
  }
  return names;
}

/**
 * @param {unknown} comments
 * @returns {string[]}
 */
function commentList(comments) {
  if (Array.isArray(comments)) {
    return comments;
  }
  if (typeof comments === "object" && comments !== null && "nodes" in comments) {
    const { nodes } = /** @type {{ nodes?: unknown }} */ (comments);
    return Array.isArray(nodes) ? nodes : [];
  }
  return [];
}

function commentBodies(comments) {
  const bodies = [];
  for (const entry of commentList(comments)) {
    if (typeof entry === "string" && entry.length > 0) {
      bodies.push(entry);
      continue;
    }
    if (typeof entry === "object" && entry !== null && "body" in entry) {
      const { body } = /** @type {{ body?: unknown }} */ (entry);
      if (typeof body === "string" && body.length > 0) {
        bodies.push(body);
      }
    }
  }
  return bodies;
}

/**
 * @param {string} root
 * @param {number} number
 * @returns {Issue}
 */
function loadIssueFromGh(root, number) {
  const output = execFileSync(
    "gh",
    ["issue", "view", String(number), "--json", "number,state,title,labels,comments,author"],
    { cwd: root, encoding: "utf8" },
  );
  const data = JSON.parse(output);
  const author =
    typeof data.author === "object" && data.author !== null ? data.author : { login: "unknown" };
  const authorLogin =
    typeof author.login === "string" && author.login.length > 0 ? author.login : "unknown";
  const authorName = typeof author.name === "string" ? author.name : "";

  return {
    authorLogin,
    authorName,
    comments: commentBodies(data.comments),
    labels: labelNames(data.labels),
    number: typeof data.number === "number" ? data.number : number,
    state: typeof data.state === "string" ? data.state : "unknown",
  };
}

/**
 * @param {string} root
 * @param {FollowUpItem} item
 */
function postIssueAction(root, item) {
  const dir = mkdtempSync(join(tmpdir(), "bondery-issue-follow-up-"));
  const bodyFile = join(dir, "body.md");
  try {
    writeFileSync(bodyFile, item.body ?? "", "utf8");
    execFileSync("gh", ["issue", "comment", String(item.number), "--body-file", bodyFile], {
      cwd: root,
      encoding: "utf8",
    });
    if (item.action === "comment-and-close") {
      execFileSync("gh", ["issue", "close", String(item.number), "--reason", "completed"], {
        cwd: root,
        encoding: "utf8",
      });
    }
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
}

/**
 * @param {string} root
 * @param {"rc" | "production"} _stage
 * @param {string} version
 */
function loadLiveFromGit(root, _stage, version) {
  const current = `v${version}`;
  execFileSync("git", ["rev-parse", "--verify", `${current}^{commit}`], {
    cwd: root,
    encoding: "utf8",
  });
  const previous = latestPreviousProductionTag(root, version);
  const commits = loadCommitsFromGit(root, previous, current);
  const numbers = collectIssueNumbers(commits);
  const issues = numbers.map((number) => loadIssueFromGh(root, number));
  return { commits, issues };
}

/**
 * @param {string[]} argv
 * @param {{ root?: string; fail?: (line: string) => void; loadFixture?: (path: string) => { commits: string[]; issues: Issue[] }; loadLive?: (root: string, stage: "rc" | "production", version: string) => { commits: string[]; issues: Issue[] } }} [context]
 * @returns {Promise<number>}
 */
async function main(
  argv,
  {
    fail = console.error,
    loadFixture: loadFixtureFn = readFixture,
    loadLive = loadLiveFromGit,
    root = defaultRepoRoot,
  } = {},
) {
  try {
    const { values } = nodeParseArgs({
      args: argv,
      options: {
        fixture: { type: "string" },
        issue: { type: "string" },
        post: { default: false, type: "boolean" },
        stage: { type: "string" },
        version: { type: "string" },
      },
      strict: true,
    });

    const { fixture, issue: issueArg, post, stage, version } = values;

    if (stage !== "rc" && stage !== "production") {
      fail("issue-follow-up: --stage must be rc or production.");
      return 2;
    }

    if (version === undefined || version.length === 0) {
      fail("issue-follow-up: --version is required.");
      return 2;
    }

    const issueNumber =
      issueArg !== undefined && issueArg.length > 0 ? Number(issueArg) : undefined;

    if (issueArg !== undefined && Number.isNaN(issueNumber)) {
      fail("issue-follow-up: --issue must be a number.");
      return 1;
    }

    const loaded = fixture !== undefined ? loadFixtureFn(fixture) : loadLive(root, stage, version);
    const { commits, issues } = loaded;

    return await run(
      {
        commits,
        issue: issueNumber,
        issues,
        post,
        stage,
        version,
      },
      {
        stdout: { write: (chunk) => process.stdout.write(chunk) },
        write: (item) => {
          postIssueAction(root, item);
        },
      },
    );
  } catch (error) {
    fail(`issue-follow-up: ${failureLine(error)}`);
    return error instanceof IssueFollowUpError ? error.code : 1;
  }
}

/**
 * @param {unknown} error
 */
function failureLine(error) {
  if (error instanceof IssueFollowUpError) {
    return error.message;
  }
  if (error instanceof Error && "stderr" in error) {
    const { stderr } = /** @type {{ stderr?: unknown }} */ (error);
    if (stderr !== undefined) {
      const [line] = String(stderr).trim().split("\n");
      if (line !== undefined && line.length > 0) {
        return line;
      }
    }
    const [line] = error.message.split("\n");
    return line !== undefined && line.length > 0 ? line : "command failed";
  }
  return "command failed";
}

const USAGE = `Usage:
  issue-follow-up.mjs --stage rc|production --version VERSION [--fixture FILE] [--post --issue N]`;

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  if (process.argv.length <= 2) {
    console.error(USAGE);
    process.exitCode = 2;
  } else {
    main(process.argv.slice(2))
      .then((code) => {
        process.exitCode = code;
      })
      .catch((error) => {
        console.error(error);
        process.exitCode = 1;
      });
  }
}

export { main };
