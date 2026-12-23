import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildWebappBootSummary } from "./webappBootSummary.js";

describe("buildWebappBootSummary", () => {
  it("includes bound URL, public URL, API, API TLS, and short git SHA", () => {
    const lines = buildWebappBootSummary(
      "http://localhost:26632",
      "https://app.usebondery.test",
      "https://api.usebondery.test",
      "/path/to/ca.pem",
      "abcdef0123456789",
    );

    assert.deepEqual(lines, [
      "URL: http://localhost:26632",
      "Public URL: https://app.usebondery.test",
      "API: https://api.usebondery.test",
      "API TLS: /path/to/ca.pem",
      "Git: abcdef0",
    ]);
  });

  it("omits Public URL when it matches the bound origin", () => {
    const origin = "https://app.usebondery.test";
    const lines = buildWebappBootSummary(
      origin,
      origin,
      "https://api.usebondery.test",
      null,
      undefined,
    );

    assert.deepEqual(lines, [
      "URL: https://app.usebondery.test",
      "API: https://api.usebondery.test",
    ]);
  });

  it("prints Public URL without a URL line when there is no bound origin", () => {
    const lines = buildWebappBootSummary(
      undefined,
      "https://app.usebondery.test",
      "https://api.usebondery.test",
      null,
      undefined,
    );

    assert.deepEqual(lines, [
      "Public URL: https://app.usebondery.test",
      "API: https://api.usebondery.test",
    ]);
  });

  it("omits API TLS when no CA file is configured", () => {
    const lines = buildWebappBootSummary(
      "http://localhost:26632",
      "https://app.usebondery.test",
      "https://api.usebondery.test",
      null,
      "deadbeef",
    );

    assert.deepEqual(lines, [
      "URL: http://localhost:26632",
      "Public URL: https://app.usebondery.test",
      "API: https://api.usebondery.test",
      "Git: deadbee",
    ]);
  });
});
