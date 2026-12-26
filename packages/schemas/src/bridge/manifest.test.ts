import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  BRIDGE_DOWNLOAD_URL_MAX_LENGTH,
  BRIDGE_DOWNLOADS_MAX,
  BRIDGE_SCOPE_MAX_LENGTH,
  type BridgeDownload,
  bridgeManifestSchema,
} from "#bridge/manifest.js";

function manifest() {
  return {
    apiBaseUrl: "https://api.example.test",
    capabilities: { linkedinConnectionSync: true },
    downloads: [] as BridgeDownload[],
    minBridgeVersion: "0.1.0",
    oauth: {
      authorizationEndpoint: "https://api.example.test/auth/oauth2/authorize",
      clientId: "bondery-bridge" as const,
      issuer: "https://api.example.test/auth",
      revocationEndpoint: "https://api.example.test/auth/oauth2/revoke",
      scopes: ["openid", "api:access"],
      tokenEndpoint: "https://api.example.test/auth/oauth2/token",
    },
    webappUrl: "https://app.example.test",
  };
}

describe("bridgeManifestSchema", () => {
  it("accepts an empty download list", () => {
    assert.deepEqual(bridgeManifestSchema.parse(manifest()), manifest());
  });

  it("requires the webapp URL", () => {
    const { webappUrl: _webappUrl, ...rest } = manifest();
    assert.equal(bridgeManifestSchema.safeParse(rest).success, false);
    assert.equal(
      bridgeManifestSchema.safeParse({ ...rest, webappUrl: "app.example.test" }).success,
      false,
    );
  });

  it("rejects a client id other than bondery-bridge", () => {
    const input = manifest();
    const oauth = { ...input.oauth, clientId: "other-client" };
    assert.equal(bridgeManifestSchema.safeParse({ ...input, oauth }).success, false);
  });

  it("rejects a non-semver floor and an over-long scope", () => {
    assert.equal(
      bridgeManifestSchema.safeParse({ ...manifest(), minBridgeVersion: "1.11.2-rc.1" }).success,
      false,
    );
    const input = manifest();
    const oauth = { ...input.oauth, scopes: ["x".repeat(BRIDGE_SCOPE_MAX_LENGTH + 1)] };
    assert.equal(bridgeManifestSchema.safeParse({ ...input, oauth }).success, false);
  });

  it("accepts each kind of download, and no EXE or MSI", () => {
    const url = "https://example.test/bridge";
    const downloads = (["microsoft-store", "appinstaller", "dmg"] as const).map((kind) => ({
      kind,
      url,
    }));
    assert.deepEqual(bridgeManifestSchema.parse({ ...manifest(), downloads }).downloads, downloads);
    for (const kind of ["exe", "msi"]) {
      const input = { ...manifest(), downloads: [{ kind, url }] };
      assert.equal(bridgeManifestSchema.safeParse(input).success, false);
    }
  });

  it("rejects more downloads than the cap and an over-long url", () => {
    const downloads = Array.from({ length: BRIDGE_DOWNLOADS_MAX + 1 }, () => ({
      kind: "dmg" as const,
      url: "https://example.test/bridge.dmg",
    }));
    assert.equal(bridgeManifestSchema.safeParse({ ...manifest(), downloads }).success, false);
    const longUrl = `https://example.test/${"a".repeat(BRIDGE_DOWNLOAD_URL_MAX_LENGTH)}`;
    assert.equal(
      bridgeManifestSchema.safeParse({
        ...manifest(),
        downloads: [{ kind: "appinstaller", url: longUrl }],
      }).success,
      false,
    );
  });
});
