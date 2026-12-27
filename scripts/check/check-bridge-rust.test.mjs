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
  it("checks the whole workspace on Linux when WebKitGTK is present", () => {
    assert.deepEqual(clippyPlan("linux", true), {
      args: WORKSPACE_CLIPPY,
      reason: null,
      testArgs: ["test", "--workspace"],
    });
  });

  it("checks the whole workspace on Windows and macOS without WebKitGTK", () => {
    for (const platform of ["win32", "darwin"]) {
      assert.deepEqual(clippyPlan(platform, false), clippyPlan("linux", true));
    }
  });

  it("checks bridge-core on Linux without WebKitGTK and says the shell crate was skipped", () => {
    const plan = clippyPlan("linux", false);
    assert.deepEqual(plan.args, CORE_CLIPPY);
    assert.deepEqual(plan.testArgs, ["test", "-p", "bridge-core"]);
    assert.match(plan.reason ?? "", WEBKIT_HEADER);
    assert.match(plan.reason ?? "", SHELL_CRATE);
  });
});
