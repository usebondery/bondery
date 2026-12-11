import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MCP_INSPECTOR_OAUTH_CLIENT_METADATA_URL } from "#dev/mcp-inspector-cimd.js";

describe("mcp inspector oauth client metadata url", () => {
  it("points at the public MCPJam Inspector CIMD", () => {
    assert.equal(
      MCP_INSPECTOR_OAUTH_CLIENT_METADATA_URL,
      "https://www.mcpjam.com/.well-known/oauth/client-metadata.json",
    );
  });
});
