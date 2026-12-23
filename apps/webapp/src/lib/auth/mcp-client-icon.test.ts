import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mcpClientFaviconUrl } from "./mcp-client-icon";

const favicon = (host: string) => `https://icons.duckduckgo.com/ip3/${host}.ico`;

describe("mcpClientFaviconUrl", () => {
  it("uses the client host, not the CDN that holds the logo", () => {
    assert.equal(
      mcpClientFaviconUrl(
        "https://chatgpt.com/oauth/client.json",
        "https://persistent.oaistatic.com/sonic/misc/openai-logo.png",
      ),
      favicon("chatgpt.com"),
    );
    assert.equal(
      mcpClientFaviconUrl("https://claude.ai/oauth/mcp-oauth-client-metadata", null),
      favicon("claude.ai"),
    );
  });

  it("maps a document-only host to the product host", () => {
    assert.equal(
      mcpClientFaviconUrl(
        "https://accountlinking.google.com/clientidmetadata/user_bound_provider/x",
        "https://www.gstatic.com/logo.png",
      ),
      favicon("gemini.google.com"),
    );
    assert.equal(
      mcpClientFaviconUrl(
        "https://nousresearch.github.io/hermes-agent/docs/oauth/client-metadata.json",
        null,
      ),
      favicon("hermesagent.com"),
    );
  });

  it("falls back to the logo host, then to nothing", () => {
    assert.equal(mcpClientFaviconUrl("abc", "https://example.com/l.png"), favicon("example.com"));
    assert.equal(mcpClientFaviconUrl("abc", null), null);
  });
});
