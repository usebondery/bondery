/**
 * The minified LinkedIn bundle stays under 150 KB and starts with the origin guard.
 */

import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const BUNDLE_BYTE_BUDGET = 150 * 1024;
const BUNDLE_PATH = join(
  fileURLToPath(new URL(".", import.meta.url)),
  "../../../dist/linkedin.iife.js",
);
const ORIGIN_GUARD = 'if(location.origin!=="https://www.linkedin.com")';

const bundleReady = existsSync(BUNDLE_PATH);

describe("linkedin bundle", () => {
  it("stays under 150 KB and starts with the origin guard", { skip: !bundleReady }, () => {
    const bytes = statSync(BUNDLE_PATH).size;
    const source = readFileSync(BUNDLE_PATH, "utf8");
    assert.ok(
      bytes < BUNDLE_BYTE_BUDGET,
      `bundle is ${bytes} bytes, budget is ${BUNDLE_BYTE_BUDGET} bytes`,
    );
    assert.equal(source.startsWith(ORIGIN_GUARD), true);
    assert.equal(source.includes("__BONDERY_BRIDGE__"), true);
    assert.equal(source.includes("connector_reply"), true);
    assert.equal(source.includes("@mantine/"), false);
    assert.equal(source.includes("chrome-extension"), false);
  });
});
