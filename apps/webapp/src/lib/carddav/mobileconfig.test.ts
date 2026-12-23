import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildMobileconfig, escapeXml } from "./mobileconfig.js";

const SERVER_URL = "https://api.usebondery.com/dav/";
const USER_ID = "0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b";
const FIXED_UUID = "11111111-2222-4333-8444-555555555555";

function build(overrides: { password?: string; serverUrl?: string } = {}): string {
  return buildMobileconfig({
    password: overrides.password ?? "secret-key",
    serverUrl: overrides.serverUrl ?? SERVER_URL,
    username: USER_ID,
    uuid: () => FIXED_UUID,
  });
}

describe("buildMobileconfig", () => {
  it("writes a plist with one carddav account payload", () => {
    const plist = build();
    assert.ok(plist.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
    assert.ok(plist.includes('<plist version="1.0">'));
    assert.equal(plist.split("<string>com.apple.carddav.account</string>").length, 2);
    assert.ok(plist.includes("<string>Configuration</string>"));
  });

  it("carries every account key from the server URL", () => {
    const plist = build();
    assert.ok(plist.includes("<key>CardDAVHostName</key><string>api.usebondery.com</string>"));
    assert.ok(plist.includes(`<key>CardDAVUsername</key><string>${USER_ID}</string>`));
    assert.ok(plist.includes("<key>CardDAVPassword</key><string>secret-key</string>"));
    assert.ok(plist.includes("<key>CardDAVUseSSL</key><true/>"));
    assert.ok(plist.includes("<key>CardDAVPort</key><integer>443</integer>"));
    assert.ok(
      plist.includes(`<key>CardDAVPrincipalURL</key><string>/dav/principals/${USER_ID}/</string>`),
    );
    assert.ok(plist.includes("<key>CardDAVAccountDescription</key><string>Bondery</string>"));
  });

  it("takes the host and port from the server URL, never a fixed host", () => {
    const plist = build({ serverUrl: "https://api.beta.example.test:8443/dav/" });
    assert.ok(plist.includes("<string>api.beta.example.test</string>"));
    assert.ok(plist.includes("<integer>8443</integer>"));
    assert.ok(!plist.includes("usebondery.com</string>"));
  });

  it("turns SSL off for a plain http server", () => {
    const plist = build({ serverUrl: "http://localhost:8080/dav/" });
    assert.ok(plist.includes("<key>CardDAVUseSSL</key><false/>"));
    assert.ok(plist.includes("<integer>8080</integer>"));
  });

  it("escapes XML special characters in values", () => {
    const plist = build({ password: `a<b>&"c'd` });
    assert.ok(plist.includes("<string>a&lt;b&gt;&amp;&quot;c&apos;d</string>"));
    assert.ok(!plist.includes("a<b>"));
  });

  it("gives the profile and the payload each a UUID and a version", () => {
    const plist = build();
    assert.equal(plist.split(`<string>${FIXED_UUID.toUpperCase()}</string>`).length, 3);
    assert.equal(plist.split("<key>PayloadVersion</key><integer>1</integer>").length, 3);
  });

  it("throws on a bad server URL", () => {
    assert.throws(() => build({ serverUrl: "not a url" }));
  });
});

describe("escapeXml", () => {
  it("escapes the five predefined entities", () => {
    assert.equal(escapeXml(`&<>"'`), "&amp;&lt;&gt;&quot;&apos;");
  });

  it("rejects a control character instead of changing the value", () => {
    assert.throws(() => escapeXml("bad\u0001value"));
  });
});
