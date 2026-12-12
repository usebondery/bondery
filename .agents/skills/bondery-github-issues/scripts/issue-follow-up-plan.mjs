/**
 * Pure planning for GitHub issue follow-up comments.
 */

const REFS_RE = /Refs #(?<number>\d+)/gu;
const RC_SUFFIX_RE = /-rc\.\d+$/u;

const DUPLICATE_LABEL = "\u{1F501} duplicate";
const NEEDS_INFO_LABEL = "\u2753 needs info";

const FEEDBACK_LINE =
  "Any other feedback, especially the frustrating kind, is welcome. It helps us make Bondery more delightful and useful for you.";

class IssueFollowUpError extends Error {
  /**
   * @param {string} message
   * @param {number} [code]
   */
  constructor(message, code = 1) {
    super(message);
    /** @type {number} */
    this.code = code;
  }
}

/**
 * @typedef {Object} Issue
 * @property {number} number
 * @property {string} state
 * @property {string} [authorName]
 * @property {string} authorLogin
 * @property {string[]} labels
 * @property {string[]} comments
 */

/**
 * @typedef {Object} FollowUpItem
 * @property {number} number
 * @property {"missing" | "skip" | "comment" | "comment-and-close"} action
 * @property {string} [reason]
 * @property {string} [body]
 */

/**
 * @param {"rc" | "production"} stage
 * @param {string} version
 */
function stageMarker(stage, version) {
  return `<!-- bondery-issue:stage=${stage};version=${version} -->`;
}

/**
 * @param {string} version
 */
function productionVersionName(version) {
  return version.replace(RC_SUFFIX_RE, "");
}

/**
 * @param {Issue} issue
 */
function greetingName(issue) {
  if (issue.authorName !== undefined && issue.authorName.length > 0) {
    return issue.authorName;
  }
  return `@${issue.authorLogin}`;
}

/**
 * @param {"rc" | "production"} stage
 * @param {string} version
 * @param {Issue} issue
 */
function formatCommentBody(stage, version, issue) {
  const name = greetingName(issue);
  const production = productionVersionName(version);

  if (stage === "rc") {
    return [
      `Hi ${name},`,
      "",
      "Thank you for reporting this.",
      "",
      `This is in the beta release v${version}. The issue stays open until ${production} is the live production release. Beta is not a self-host update.`,
      "",
      FEEDBACK_LINE,
      "",
      "Sveetya",
      "",
      stageMarker(stage, version),
    ].join("\n");
  }

  return [
    `Hi ${name},`,
    "",
    "Thank you for reporting this.",
    "",
    `This is fixed in ${version}.`,
    `Changelog: https://usebondery.com/docs/changelog/${version}`,
    "",
    `If you run Bondery yourself, update to ${version}. Update api and webapp together: https://usebondery.com/docs/deploy/update`,
    "",
    `If you use the hosted app, it is already on ${version}.`,
    "",
    FEEDBACK_LINE,
    "",
    "Sveetya",
    "",
    stageMarker(stage, version),
  ].join("\n");
}

/**
 * @param {string[]} commits
 * @returns {number[]}
 */
function collectIssueNumbers(commits) {
  const numbers = new Set();
  for (const commit of commits) {
    for (const match of commit.matchAll(REFS_RE)) {
      const value = match.groups?.number;
      if (value !== undefined) {
        numbers.add(Number(value));
      }
    }
  }
  return [...numbers].sort((left, right) => left - right);
}

/**
 * @param {Issue} issue
 * @param {"rc" | "production"} stage
 * @param {string} version
 * @returns {FollowUpItem | null}
 */
function skipReason(issue, stage, version) {
  if (issue.state.toLowerCase() !== "open") {
    return { action: "skip", number: issue.number, reason: "closed" };
  }

  if (issue.labels.includes(DUPLICATE_LABEL)) {
    return { action: "skip", number: issue.number, reason: "duplicate" };
  }

  if (issue.labels.includes(NEEDS_INFO_LABEL)) {
    return { action: "skip", number: issue.number, reason: "needs-info" };
  }

  const marker = stageMarker(stage, version);
  if (issue.comments.some((comment) => comment.includes(marker))) {
    return { action: "skip", number: issue.number, reason: "stage-marker" };
  }

  return null;
}

/**
 * @param {{ stage: "rc" | "production"; version: string; commits: string[]; issues: Issue[] }} input
 * @returns {FollowUpItem[]}
 */
function planFollowUp(input) {
  const { commits, issues, stage, version } = input;
  const byNumber = new Map(issues.map((issue) => [issue.number, issue]));
  const numbers = collectIssueNumbers(commits);
  const plan = [];

  for (const number of numbers) {
    const issue = byNumber.get(number);
    if (issue === undefined) {
      plan.push({ action: "missing", number });
      continue;
    }

    const skipped = skipReason(issue, stage, version);
    if (skipped !== null) {
      plan.push(skipped);
      continue;
    }

    const body = formatCommentBody(stage, version, issue);
    if (stage === "rc") {
      plan.push({ action: "comment", body, number });
    } else {
      plan.push({ action: "comment-and-close", body, number, reason: "completed" });
    }
  }

  return plan;
}

/**
 * @param {FollowUpItem} item
 */
function formatDryRunBlock(item) {
  const lines = [`issue #${item.number}`, `action: ${item.action}`];
  if (item.reason !== undefined && item.action !== "comment") {
    lines.push(`reason: ${item.reason}`);
  }
  if (item.body !== undefined) {
    lines.push("---", item.body, "---");
  }
  return `${lines.join("\n")}\n`;
}

/**
 * @param {FollowUpItem[]} items
 */
function formatDryRun(items) {
  return items.map((item) => formatDryRunBlock(item)).join("\n");
}

/**
 * @param {{
 *   stage: "rc" | "production";
 *   version: string;
 *   commits: string[];
 *   issues: Issue[];
 *   post?: boolean;
 *   issue?: number;
 * }} options
 * @param {{ stdout: { write: (chunk: string) => void }; write: (item: FollowUpItem) => Promise<void> | void }} io
 * @returns {Promise<number>}
 */
async function run(options, io) {
  const post = options.post ?? false;

  if (post && options.issue === undefined) {
    throw new IssueFollowUpError("--issue is required when --post is set.");
  }

  const items = planFollowUp({
    commits: options.commits,
    issues: options.issues,
    stage: options.stage,
    version: options.version,
  });

  io.stdout.write(formatDryRun(items));

  if (post && options.issue !== undefined) {
    const target = items.find((item) => item.number === options.issue);
    if (
      target !== undefined &&
      (target.action === "comment" || target.action === "comment-and-close")
    ) {
      await io.write(target);
    }
  }

  return 0;
}

export {
  collectIssueNumbers,
  formatCommentBody,
  formatDryRun,
  greetingName,
  IssueFollowUpError,
  planFollowUp,
  productionVersionName,
  run,
  stageMarker,
};
