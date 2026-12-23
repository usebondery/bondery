/**
 * The PostHog connection both API telemetry modules read through the `analytics` entry.
 *
 * The cases that matter are the ones the old inline reads got wrong or never covered: a shipped
 * placeholder must not start a client, and a blank host must fall back to the EU cloud.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DEFAULT_POSTHOG_HOST, resolvePosthogConnection } from "#features/analytics.js";
import { POSTHOG_HOST_ENV_KEY, POSTHOG_PROJECT_ENV_KEY } from "#features/registry.js";

describe("resolvePosthogConnection", () => {
  it("returns null when no project key is set", () => {
    assert.equal(resolvePosthogConnection({}), null);
    assert.equal(resolvePosthogConnection({ [POSTHOG_PROJECT_ENV_KEY]: "" }), null);
    assert.equal(resolvePosthogConnection({ [POSTHOG_PROJECT_ENV_KEY]: "   " }), null);
  });

  it("reads an angle-bracket template as no key", () => {
    assert.equal(resolvePosthogConnection({ [POSTHOG_PROJECT_ENV_KEY]: "<phc_your_key>" }), null);
  });

  it("falls back to the EU cloud host when the host is blank or missing", () => {
    const expected = { host: DEFAULT_POSTHOG_HOST, projectKey: "phc_real" };

    assert.deepEqual(resolvePosthogConnection({ [POSTHOG_PROJECT_ENV_KEY]: "phc_real" }), expected);
    assert.deepEqual(
      resolvePosthogConnection({
        [POSTHOG_HOST_ENV_KEY]: "  ",
        [POSTHOG_PROJECT_ENV_KEY]: "phc_real",
      }),
      expected,
    );
  });

  it("uses a self-hosted host and trims the key", () => {
    assert.deepEqual(
      resolvePosthogConnection({
        [POSTHOG_HOST_ENV_KEY]: "https://posthog.example.test",
        [POSTHOG_PROJECT_ENV_KEY]: " phc_real ",
      }),
      { host: "https://posthog.example.test", projectKey: "phc_real" },
    );
  });

  it("ignores a value that is not a string", () => {
    // `fastify.config` coerces some keys. An analytics key is a string, so any other type
    // reads as unset rather than being stringified into a key.
    assert.equal(resolvePosthogConnection({ [POSTHOG_PROJECT_ENV_KEY]: 12_345 }), null);
  });
});
