import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  assertDistinctFirstPartyOAuthClientIds,
  BRIDGE_OAUTH_CLIENT_ID,
  resolveFirstPartyOAuthClients,
} from "#env/oauth-client-ids.js";

const MUST_BE_DISTINCT_RE = /must be distinct/u;

function setExtension(value: string | undefined): void {
  if (value === undefined) {
    delete process.env["BONDERY_PUBLIC_OAUTH_CLIENT_ID"];
    return;
  }
  process.env["BONDERY_PUBLIC_OAUTH_CLIENT_ID"] = value;
}

function setWebapp(value: string | undefined): void {
  if (value === undefined) {
    delete process.env["BONDERY_PUBLIC_WEBAPP_OAUTH_CLIENT_ID"];
    return;
  }
  process.env["BONDERY_PUBLIC_WEBAPP_OAUTH_CLIENT_ID"] = value;
}

function withClientIds(ids: { extension?: string; webapp?: string }, run: () => void): void {
  const previousExtension = process.env["BONDERY_PUBLIC_OAUTH_CLIENT_ID"];
  const previousWebapp = process.env["BONDERY_PUBLIC_WEBAPP_OAUTH_CLIENT_ID"];
  setExtension(ids.extension);
  setWebapp(ids.webapp);
  try {
    run();
  } finally {
    setExtension(previousExtension);
    setWebapp(previousWebapp);
  }
}

describe("resolveFirstPartyOAuthClients", { concurrency: 1 }, () => {
  it("reads webapp and extension from env and uses the Bridge constant", () => {
    withClientIds({ extension: " ext-id ", webapp: "webapp-id" }, () => {
      assert.deepEqual(resolveFirstPartyOAuthClients(), {
        bridge: BRIDGE_OAUTH_CLIENT_ID,
        extension: "ext-id",
        webapp: "webapp-id",
      });
    });
  });

  it("returns empty strings when an env id is missing", () => {
    withClientIds({}, () => {
      const clients = resolveFirstPartyOAuthClients();
      assert.equal(clients.bridge, "bondery-bridge");
      assert.equal(clients.extension, "");
      assert.equal(clients.webapp, "");
    });
  });
});

describe("assertDistinctFirstPartyOAuthClientIds", { concurrency: 1 }, () => {
  it("allows distinct ids", () => {
    withClientIds({ extension: "extension-client", webapp: "webapp-client" }, () => {
      assert.doesNotThrow(() => assertDistinctFirstPartyOAuthClientIds());
    });
  });

  it("no-ops when either env id is missing", () => {
    withClientIds({ extension: "extension-client" }, () => {
      assert.doesNotThrow(() => assertDistinctFirstPartyOAuthClientIds());
    });
    withClientIds({ webapp: "webapp-client" }, () => {
      assert.doesNotThrow(() => assertDistinctFirstPartyOAuthClientIds());
    });
    withClientIds({ extension: "  ", webapp: "webapp-client" }, () => {
      assert.doesNotThrow(() => assertDistinctFirstPartyOAuthClientIds());
    });
  });

  it("rejects a shared id", () => {
    withClientIds({ extension: "same-id", webapp: "same-id" }, () => {
      assert.throws(() => assertDistinctFirstPartyOAuthClientIds(), MUST_BE_DISTINCT_RE);
    });
    withClientIds({ extension: "  same-id  ", webapp: "same-id" }, () => {
      assert.throws(() => assertDistinctFirstPartyOAuthClientIds(), MUST_BE_DISTINCT_RE);
    });
  });

  it("rejects an env id that copies the Bridge constant", () => {
    withClientIds({ extension: BRIDGE_OAUTH_CLIENT_ID, webapp: "webapp-client" }, () => {
      assert.throws(() => assertDistinctFirstPartyOAuthClientIds(), MUST_BE_DISTINCT_RE);
    });
    withClientIds({ extension: "extension-client", webapp: BRIDGE_OAUTH_CLIENT_ID }, () => {
      assert.throws(() => assertDistinctFirstPartyOAuthClientIds(), MUST_BE_DISTINCT_RE);
    });
  });
});
