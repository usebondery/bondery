import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { describe, it } from "node:test";
import { npxCommand } from "./npx-command.mjs";

const VERSION_RE = /^\d+\.\d+\.\d+/u;

describe("npxCommand", () => {
  it("starts npx without a shell on this platform", () => {
    const { args, command } = npxCommand(["--version"]);
    const result = spawnSync(command, args, { encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, VERSION_RE);
  });

  it("passes arguments with shell characters through unchanged", () => {
    const risky = ["a b", "x & echo injected", '"quoted"'];
    assert.deepEqual(npxCommand(risky, { platform: "linux" }).args, risky);
    assert.deepEqual(npxCommand(risky, { platform: "win32" }).args.slice(1), risky);
  });
});
