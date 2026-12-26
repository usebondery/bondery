import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import AdmZip from "adm-zip";

import { applyDemoStory } from "./bondery/demo-story.mjs";

const ZIP_PATH = fileURLToPath(new URL("./bondery/bondery-sample-export.zip", import.meta.url));

/**
 * @param {unknown} value
 * @returns {unknown}
 */
function asUnknown(value) {
  return value;
}

function readExport() {
  return Object.fromEntries(
    new AdmZip(ZIP_PATH)
      .getEntries()
      .filter((entry) => entry.entryName.endsWith(".json"))
      .map((entry) => [entry.entryName, asUnknown(JSON.parse(entry.getData().toString("utf8")))]),
  );
}

describe("demo story", () => {
  it("is already packed into the committed sample export", () => {
    const committed = readExport();
    assert.deepEqual(
      applyDemoStory(committed),
      committed,
      "Run node packages/tests/sample-data/bondery/build-sample-zip.mjs",
    );
  });

  it("keeps the manifest counts equal to the records", () => {
    const files = readExport();
    for (const { count, name } of files["manifest.json"].files) {
      assert.equal(files[name].records.length, count, name);
    }
  });
});
