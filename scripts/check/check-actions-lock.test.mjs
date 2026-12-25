import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  INSTALL_EXTENSION,
  INSTALL_GH,
  isMissingExtension,
  isMissingGh,
} from "./check-actions-lock.mjs";

const INSTALL_COMMAND_RE = /gh extension install github\/gh-actions-lock --pin v0\.5\.1/u;

describe("check-actions-lock", () => {
  it("detects a missing gh binary", () => {
    assert.equal(isMissingGh({ error: { code: "ENOENT" }, status: null }), true);
    assert.equal(isMissingGh({ error: undefined, status: 0 }), false);
  });

  it("detects a missing gh-actions-lock extension", () => {
    assert.equal(
      isMissingExtension({
        error: undefined,
        status: 1,
        stderr: 'unknown command "actions-lock" for "gh"',
        stdout: "",
      }),
      true,
    );
    assert.equal(
      isMissingExtension({
        error: undefined,
        status: 0,
        stderr: "",
        stdout: "actions-lock version v0.5.1",
      }),
      false,
    );
  });

  it("names the install command in the missing-tool messages", () => {
    assert.match(INSTALL_GH, INSTALL_COMMAND_RE);
    assert.match(INSTALL_EXTENSION, INSTALL_COMMAND_RE);
  });
});
