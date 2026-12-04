import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { parseProduct, stopHookResult } from "./agent-stop-hook.mjs";

const FAIL = { status: 1, stderr: "types boom", stdout: "FAIL types (1.0s)" };
const PASS = { status: 0, stdout: "check:changed: all checks passed" };
const SKIPPED = { status: 3, stdout: "skipped env" };
const PRODUCT_FLAG_RE = /--product claude or --product cursor/u;

describe("parseProduct", () => {
  it("accepts claude and cursor", () => {
    assert.equal(parseProduct(["--product", "claude"]), "claude");
    assert.equal(parseProduct(["node", "hook.mjs", "--product", "cursor"]), "cursor");
  });

  it("rejects a missing or unknown product", () => {
    assert.throws(() => parseProduct([]), PRODUCT_FLAG_RE);
    assert.throws(() => parseProduct(["--product", "devin"]), PRODUCT_FLAG_RE);
  });
});

describe("stopHookResult", () => {
  it("lets Claude continue once, then stands down", () => {
    const first = stopHookResult("claude", {}, FAIL);
    assert.equal(first.exitCode, 2);
    assert.ok(first.stderr.includes("FAIL types"));
    assert.ok(first.stderr.includes("pnpm run check:changed"));
    assert.equal(first.stdout, "");

    const second = stopHookResult("claude", { stop_hook_active: true }, FAIL);
    assert.equal(second.exitCode, 0);
    assert.equal(second.stderr, "");
  });

  it("allows Claude when check:changed passes or skips for a live dev session", () => {
    assert.equal(stopHookResult("claude", {}, PASS).exitCode, 0);
    assert.equal(stopHookResult("claude", {}, SKIPPED).exitCode, 0);
  });

  it("asks Cursor to continue with a follow-up when the check fails", () => {
    const result = stopHookResult("cursor", { loop_count: 0, status: "completed" }, FAIL);
    assert.equal(result.exitCode, 0);
    const body = asFollowup(result.stdout);
    assert.ok(body.followup_message.includes("FAIL types"));
    assert.ok(body.followup_message.includes("types boom"));
    assert.ok(body.followup_message.includes("pnpm run check:changed"));
  });

  it("does not follow up when Cursor already aborted, or when the check passed", () => {
    assert.equal(stopHookResult("cursor", { status: "aborted" }, FAIL).stdout, "{}\n");
    assert.equal(stopHookResult("cursor", { status: "completed" }, PASS).stdout, "{}\n");
    assert.equal(stopHookResult("cursor", { status: "completed" }, SKIPPED).stdout, "{}\n");
  });
});

/** @param {unknown} value */
function asUnknown(value) {
  return value;
}

/** @param {string} stdout */
function asFollowup(stdout) {
  const parsed = asUnknown(JSON.parse(stdout));
  if (typeof parsed !== "object" || parsed === null || !("followup_message" in parsed)) {
    throw new Error("expected followup_message");
  }
  if (typeof parsed.followup_message !== "string") {
    throw new Error("expected followup_message string");
  }
  return { followup_message: parsed.followup_message };
}
