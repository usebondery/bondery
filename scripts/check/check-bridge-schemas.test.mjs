import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { schemaFileDrift } from "./check-bridge-schemas.mjs";

describe("schemaFileDrift", () => {
  it("stays silent when the generated files match", () => {
    const files = new Map([
      ["bridge-manifest.json", "{}\n"],
      ["bridge-trigger.json", '"schedule"\n'],
    ]);
    assert.deepEqual(schemaFileDrift(files, new Map(files)), []);
  });

  it("fires when one file differs by a character", () => {
    const before = new Map([["bridge-manifest.json", '{"title":"BridgeManifest"}\n']]);
    const after = new Map([["bridge-manifest.json", '{"title":"BridgeManifestX"}\n']]);
    assert.deepEqual(schemaFileDrift(before, after), ["bridge-manifest.json"]);
  });

  it("fires when a schema file is missing or extra", () => {
    const before = new Map([["bridge-manifest.json", "{}\n"]]);
    const after = new Map([
      ["bridge-manifest.json", "{}\n"],
      ["extra.json", "{}\n"],
    ]);
    assert.deepEqual(schemaFileDrift(before, after), ["extra.json"]);
    assert.deepEqual(schemaFileDrift(after, before), ["extra.json"]);
  });
});
