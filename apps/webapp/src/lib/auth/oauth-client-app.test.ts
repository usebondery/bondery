import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolveOAuthClientApp } from "./oauth-client-app";

describe("resolveOAuthClientApp", () => {
  it("knows an app by the host of its client document", () => {
    assert.equal(
      resolveOAuthClientApp("https://claude.ai/oauth/mcp-oauth-client-metadata"),
      "claude",
    );
    assert.equal(resolveOAuthClientApp("https://www.cursor.com/oauth/client.json"), "cursor");
    assert.equal(
      resolveOAuthClientApp("https://accountlinking.google.com/clientidmetadata/x"),
      "gemini",
    );
  });

  it("gives no logo to a lookalike", () => {
    for (const clientId of [
      "https://notclaude.ai/client.json",
      "https://claude.ai.example.com/client.json",
      "https://example.com/claude.ai",
      "https://claude.ai@example.com/client.json",
      "http://claude.ai/client.json",
      "claude",
      "",
    ]) {
      assert.equal(resolveOAuthClientApp(clientId), undefined, clientId);
    }
  });
});
