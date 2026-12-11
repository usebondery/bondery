import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildWebsiteBootSummary } from "./websiteBootSummary.js";

const LONG_GIT_SHA = "abcdef1234567890abcdef";

describe("buildWebsiteBootSummary", () => {
  it("prints the bound URL, a different public URL, and a 7-character git SHA", () => {
    assert.deepEqual(
      buildWebsiteBootSummary("http://localhost:26630", "https://usebondery.test", LONG_GIT_SHA),
      ["URL: http://localhost:26630", "Public URL: https://usebondery.test", "Git: abcdef1"],
    );
  });

  it("omits the public URL when it equals the bound origin", () => {
    assert.deepEqual(
      buildWebsiteBootSummary("https://usebondery.test", "https://usebondery.test", LONG_GIT_SHA),
      ["URL: https://usebondery.test", "Git: abcdef1"],
    );
  });

  it("prints the public URL when no origin is bound", () => {
    assert.deepEqual(buildWebsiteBootSummary(undefined, "https://usebondery.test", LONG_GIT_SHA), [
      "Public URL: https://usebondery.test",
      "Git: abcdef1",
    ]);
  });

  it("omits the git line when the SHA is absent", () => {
    assert.deepEqual(
      buildWebsiteBootSummary("http://localhost:26630", "https://usebondery.test", undefined),
      ["URL: http://localhost:26630", "Public URL: https://usebondery.test"],
    );
  });
});
