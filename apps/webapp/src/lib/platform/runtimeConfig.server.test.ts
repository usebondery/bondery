import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { FeatureAvailability } from "@bondery/schemas/features";
import {
  joinApiUrl,
  normalizeApiBaseUrl,
  resolvePublicApiBaseUrl,
  resolveServerApiBaseUrl,
} from "../api/resolveServerApiUrl.js";
import { WEBAPP_INTERNAL_API_URL_ENV, WEBAPP_RUNTIME_ENV } from "./runtimeConfig.env.js";
import {
  buildWebappRuntimeConfigFromEnv,
  validateWebappRuntimeConfigAtStartup,
} from "./runtimeConfig.server.js";

const PRODUCTION_ENV = {
  BONDERY_PRIVATE_WEBAPP_OAUTH_CLIENT_SECRET: "a".repeat(32),
  BONDERY_PRIVATE_WEBAPP_SESSION_SECRET: "b".repeat(32),
  BONDERY_PUBLIC_API_URL: "https://api.acme.test",
  BONDERY_PUBLIC_STORAGE_URL: "https://storage.acme.test",
  BONDERY_PUBLIC_WEBAPP_OAUTH_CLIENT_ID: "webapp-client",
  BONDERY_PUBLIC_WEBAPP_URL: "https://app.acme.test",
  BONDERY_PUBLIC_WEBSITE_URL: "https://acme.test",
  NODE_ENV: "production",
} as const;

/** Runs the startup check with exactly this environment. */
function validateWith(env: NodeJS.ProcessEnv) {
  const previous = process.env;
  process.env = env;
  try {
    return validateWebappRuntimeConfigAtStartup();
  } finally {
    process.env = previous;
  }
}

/** The API's boot snapshot, which the caller fetches and passes in. */
const FEATURES: FeatureAvailability[] = [
  { id: "billing", reason: "operator_disabled", state: "disabled" },
  { id: "address-lookup", reason: "available", state: "available" },
];

describe("webapp runtime config", () => {
  it("builds a strict allowlisted config from env", () => {
    const previous = { ...process.env };

    process.env[WEBAPP_RUNTIME_ENV.apiUrl] = "https://api.example.com";
    process.env[WEBAPP_RUNTIME_ENV.webappUrl] = "https://app.example.com";
    process.env[WEBAPP_RUNTIME_ENV.websiteUrl] = "https://example.com";
    process.env[WEBAPP_RUNTIME_ENV.posthogKey] = "";
    process.env[WEBAPP_RUNTIME_ENV.posthogHost] = "";
    process.env["PRIVATE_SHOULD_NOT_LEAK"] = "nope";
    process.env[WEBAPP_INTERNAL_API_URL_ENV] = "http://api:26631";

    const cfg = buildWebappRuntimeConfigFromEnv(FEATURES);
    assert.equal(cfg.apiBaseUrl, "https://api.example.com");
    assert.deepEqual(cfg.features, FEATURES);
    assert.equal(cfg.webappUrl, "https://app.example.com");
    assert.equal(cfg.websiteUrl, "https://example.com");
    assert.equal("PRIVATE_SHOULD_NOT_LEAK" in (cfg as unknown as Record<string, unknown>), false);
    assert.equal(WEBAPP_INTERNAL_API_URL_ENV in (cfg as unknown as Record<string, unknown>), false);
    assert.equal(
      JSON.stringify(cfg).includes("http://api:26631"),
      false,
      "internal API URL must never appear in public runtime config",
    );

    process.env = previous;
  });

  it("starts with valid production settings, before the API can be asked for features", () => {
    assert.deepEqual(validateWith(PRODUCTION_ENV).features, []);
  });

  it("names every setting to fix in one error", () => {
    assert.throws(
      () =>
        validateWith({
          ...PRODUCTION_ENV,
          BONDERY_PRIVATE_WEBAPP_SESSION_SECRET: "short",
          BONDERY_PUBLIC_API_URL: "https://api.example.com",
          BONDERY_PUBLIC_STORAGE_URL: "",
        }),
      (error: Error) =>
        error.message.includes("BONDERY_PRIVATE_WEBAPP_SESSION_SECRET must have at least 32") &&
        error.message.includes("BONDERY_PUBLIC_API_URL is still the example.com placeholder") &&
        error.message.includes("BONDERY_PUBLIC_STORAGE_URL is missing"),
    );
  });
});

describe("resolveServerApiBaseUrl", () => {
  it("prefers BONDERY_INFRA_INTERNAL_API_URL when set", () => {
    const base = resolveServerApiBaseUrl({
      [WEBAPP_INTERNAL_API_URL_ENV]: "http://api:26631/",
      [WEBAPP_RUNTIME_ENV.apiUrl]: "https://api.example.com",
    });
    assert.equal(base, "http://api:26631");
  });

  it("falls back to BONDERY_PUBLIC_API_URL when internal is unset", () => {
    const base = resolveServerApiBaseUrl({
      [WEBAPP_RUNTIME_ENV.apiUrl]: "https://api.example.com/api",
    });
    assert.equal(base, "https://api.example.com");
  });
});

describe("resolvePublicApiBaseUrl", () => {
  it("always uses BONDERY_PUBLIC_API_URL even when internal URL is set", () => {
    const base = resolvePublicApiBaseUrl({
      [WEBAPP_INTERNAL_API_URL_ENV]: "http://api:26631",
      [WEBAPP_RUNTIME_ENV.apiUrl]: "https://api.example.com",
    });
    assert.equal(base, "https://api.example.com");
  });

  it("normalizes trailing slashes and /api suffix", () => {
    assert.equal(normalizeApiBaseUrl("https://api.example.com/api/"), "https://api.example.com");
    assert.equal(
      joinApiUrl("https://api.example.com", "contacts"),
      "https://api.example.com/api/contacts",
    );
    assert.equal(
      joinApiUrl("https://api.example.com", "/api/extension/manifest"),
      "https://api.example.com/api/extension/manifest",
    );
  });
});
