import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { formatCommentBody, planFollowUp, run, stageMarker } from "./issue-follow-up-plan.mjs";

const RC_VERSION = "1.9.0-rc.1";
const PRODUCTION_VERSION = "1.9.0";

const OPEN_ISSUE = {
  authorLogin: "ada",
  authorName: "Ada",
  comments: [],
  labels: ["🐛 bug"],
  number: 12,
  state: "open",
};

const RC_BODY = formatCommentBody("rc", RC_VERSION, OPEN_ISSUE);
const PRODUCTION_BODY = formatCommentBody("production", PRODUCTION_VERSION, OPEN_ISSUE);

const RC_MARKER_RE = /<!-- bondery-issue:stage=rc;version=1\.9\.0-rc\.1 -->/u;
const RC_BETA_RE = /beta release v1\.9\.0-rc\.1/u;
const RC_UNTIL_RE = /until 1\.9\.0 is the live production release/u;
const CHANGELOG_RE = /Changelog: https:\/\/usebondery\.com\/docs\/changelog\/1\.9\.0/u;
const UPDATE_RE = /https:\/\/usebondery\.com\/docs\/deploy\/update/u;
const PRODUCTION_MARKER_RE = /<!-- bondery-issue:stage=production;version=1\.9\.0 -->/u;
const ACTION_COMMENT_RE = /action: comment/u;
const ACTION_CLOSE_RE = /action: comment-and-close/u;

/**
 * @param {string[]} chunks
 */
function collectStdout(chunks) {
  return (chunk) => {
    chunks.push(chunk);
  };
}

function discardStdout() {
  // Dry-run tests do not record stdout.
}

describe("planFollowUp", () => {
  it("returns RC comment for Refs #12 and ignores Fixes", () => {
    const plan = planFollowUp({
      commits: ["fix: avatar\n\nRefs #12\n", "chore: noop\n\nFixes #12\n"],
      issues: [OPEN_ISSUE],
      stage: "rc",
      version: RC_VERSION,
    });

    assert.equal(plan.length, 1);
    assert.equal(plan[0]?.action, "comment");
    assert.equal(plan[0]?.body, RC_BODY);
    assert.match(plan[0]?.body ?? "", RC_MARKER_RE);
    assert.match(plan[0]?.body ?? "", RC_BETA_RE);
    assert.match(plan[0]?.body ?? "", RC_UNTIL_RE);
  });

  it("treats GitHub state OPEN as open", () => {
    const plan = planFollowUp({
      commits: ["fix: avatar\n\nRefs #12\n"],
      issues: [{ ...OPEN_ISSUE, state: "OPEN" }],
      stage: "rc",
      version: RC_VERSION,
    });

    assert.equal(plan[0]?.action, "comment");
  });

  it("returns production comment-and-close with URLs and marker", () => {
    const plan = planFollowUp({
      commits: ["fix: avatar\n\nRefs #12\n"],
      issues: [OPEN_ISSUE],
      stage: "production",
      version: PRODUCTION_VERSION,
    });

    assert.equal(plan.length, 1);
    assert.equal(plan[0]?.action, "comment-and-close");
    assert.equal(plan[0]?.reason, "completed");
    assert.equal(plan[0]?.body, PRODUCTION_BODY);
    assert.match(plan[0]?.body ?? "", CHANGELOG_RE);
    assert.match(plan[0]?.body ?? "", UPDATE_RE);
    assert.match(plan[0]?.body ?? "", PRODUCTION_MARKER_RE);
  });

  it("skips when the stage marker is already in comments", () => {
    const marker = stageMarker("rc", RC_VERSION);
    const plan = planFollowUp({
      commits: ["fix: avatar\n\nRefs #12\n"],
      issues: [{ ...OPEN_ISSUE, comments: [`prior\n\n${marker}`] }],
      stage: "rc",
      version: RC_VERSION,
    });

    assert.deepEqual(plan, [{ action: "skip", number: 12, reason: "stage-marker" }]);
  });
});

describe("planFollowUp skips", () => {
  it("skips duplicate and needs-info labels", () => {
    const commits = ["fix: x\n\nRefs #12\nRefs #13\n"];
    const plan = planFollowUp({
      commits,
      issues: [
        { ...OPEN_ISSUE, labels: ["🔁 duplicate"] },
        {
          ...OPEN_ISSUE,
          authorLogin: "bob",
          authorName: "Bob",
          labels: ["❓ needs info"],
          number: 13,
        },
      ],
      stage: "rc",
      version: RC_VERSION,
    });

    assert.deepEqual(plan, [
      { action: "skip", number: 12, reason: "duplicate" },
      { action: "skip", number: 13, reason: "needs-info" },
    ]);
  });

  it("skips closed issues", () => {
    const plan = planFollowUp({
      commits: ["fix: x\n\nRefs #12\n"],
      issues: [{ ...OPEN_ISSUE, state: "CLOSED" }],
      stage: "rc",
      version: RC_VERSION,
    });

    assert.deepEqual(plan, [{ action: "skip", number: 12, reason: "closed" }]);
  });
});

describe("run", () => {
  it("dry-run writes stdout and does not call io.write", async () => {
    const chunks = [];
    const code = await run(
      {
        commits: ["fix: avatar\n\nRefs #12\n"],
        issues: [OPEN_ISSUE],
        post: false,
        stage: "rc",
        version: RC_VERSION,
      },
      {
        stdout: { write: collectStdout(chunks) },
        write: () => {
          throw new Error("io.write must not run");
        },
      },
    );

    assert.equal(code, 0);
    const out = chunks.join("");
    assert.match(out, ACTION_COMMENT_RE);
  });

  it("production dry-run reports comment-and-close", async () => {
    const chunks = [];
    await run(
      {
        commits: ["fix: avatar\n\nRefs #12\n"],
        issues: [OPEN_ISSUE],
        post: false,
        stage: "production",
        version: PRODUCTION_VERSION,
      },
      {
        stdout: { write: collectStdout(chunks) },
        write: () => {
          throw new Error("io.write must not run");
        },
      },
    );
    assert.match(chunks.join(""), ACTION_CLOSE_RE);
  });

  it("post without issue does not call io.write", async () => {
    let writes = 0;
    await assert.rejects(
      () =>
        run(
          {
            commits: ["fix: avatar\n\nRefs #12\n"],
            issues: [OPEN_ISSUE],
            post: true,
            stage: "rc",
            version: RC_VERSION,
          },
          {
            stdout: { write: discardStdout },
            write: () => {
              writes += 1;
            },
          },
        ),
      (error) => error instanceof Error && error.message.includes("--issue is required"),
    );
    assert.equal(writes, 0);
  });

  it("post with issue calls io.write once for a comment action", async () => {
    const written = [];
    await run(
      {
        commits: ["fix: avatar\n\nRefs #12\n"],
        issue: 12,
        issues: [OPEN_ISSUE],
        post: true,
        stage: "rc",
        version: RC_VERSION,
      },
      {
        stdout: { write: discardStdout },
        write: (item) => {
          written.push(item);
        },
      },
    );
    assert.equal(written.length, 1);
    assert.equal(written[0]?.action, "comment");
  });
});
