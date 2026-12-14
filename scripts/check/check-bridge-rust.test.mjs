import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { clippyPlan } from "./check-bridge-rust.mjs";

const WEBKIT_HEADER = /webkit2gtk-4\.1/;
const SHELL_CRATE = /shell crate/;

describe("clippyPlan", () => {
  it("runs clippy when WebKitGTK is present", () => {
    assert.deepEqual(clippyPlan(true), { reason: null, run: true });
  });

  it("skips clippy on the shell crate and says why", () => {
    const plan = clippyPlan(false);
    assert.equal(plan.run, false);
    assert.match(plan.reason ?? "", WEBKIT_HEADER);
    assert.match(plan.reason ?? "", SHELL_CRATE);
  });
});
