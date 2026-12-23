import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { clippyPlan } from "./check-bridge-rust.mjs";

const WEBKIT_HEADER = /webkit2gtk-4\.1/u;
const SHELL_CRATE = /shell crate/u;
const WORKSPACE_CLIPPY = [
  "clippy",
  "--workspace",
  "--all-targets",
  "--all-features",
  "--",
  "-D",
  "warnings",
];
const CORE_CLIPPY = [
  "clippy",
  "-p",
  "bridge-core",
  "--all-targets",
  "--all-features",
  "--",
  "-D",
  "warnings",
];

describe("clippyPlan", () => {
  it("runs workspace clippy when WebKitGTK is present", () => {
    assert.deepEqual(clippyPlan(true), { args: WORKSPACE_CLIPPY, reason: null });
  });

  it("runs bridge-core clippy and says the shell crate was skipped", () => {
    const plan = clippyPlan(false);
    assert.deepEqual(plan.args, CORE_CLIPPY);
    assert.match(plan.reason ?? "", WEBKIT_HEADER);
    assert.match(plan.reason ?? "", SHELL_CRATE);
  });
});
