import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { bridgeVersionFailures } from "./check-min-bridge-version.mjs";

describe("bridgeVersionFailures", () => {
  it("accepts a 3-part semver", () => {
    assert.deepEqual(bridgeVersionFailures("0.1.0"), []);
  });

  it("rejects a CalVer release candidate and an empty value", () => {
    assert.equal(bridgeVersionFailures("1.11.5-rc.1").length, 1);
    assert.equal(bridgeVersionFailures("").length, 1);
  });
});
