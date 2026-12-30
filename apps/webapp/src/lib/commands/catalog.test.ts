import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { COMMAND_CATALOG, findCommandCollisions } from "./catalog.js";

describe("command catalog", () => {
  it("has unique ids and unique hotkeys", () => {
    const { duplicateHotkeys, duplicateIds } = findCommandCollisions(COMMAND_CATALOG);
    assert.deepEqual(duplicateIds, []);
    assert.deepEqual(duplicateHotkeys, []);
  });

  it("gives description and keywords to palette commands", () => {
    const palette = COMMAND_CATALOG.filter((command) => command.showInPalette);
    assert.ok(palette.every((command) => Boolean(command.descriptionKey)));
    assert.ok(palette.every((command) => command.keywords.length > 0));
  });

  it("omits description and keywords on shortcut-only commands", () => {
    const shortcutOnly = COMMAND_CATALOG.filter((command) => !command.showInPalette);
    assert.equal(
      shortcutOnly.every((command) => !("descriptionKey" in command || "keywords" in command)),
      true,
    );
  });
});
