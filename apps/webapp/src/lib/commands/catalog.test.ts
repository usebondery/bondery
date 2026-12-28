import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { COMMAND_CATALOG, findCommandCollisions } from "./catalog.js";

describe("command catalog", () => {
  it("has unique ids and unique hotkeys", () => {
    const { duplicateHotkeys, duplicateIds } = findCommandCollisions(COMMAND_CATALOG);
    assert.deepEqual(duplicateIds, []);
    assert.deepEqual(duplicateHotkeys, []);
  });
});
