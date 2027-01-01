import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { McpConsentListItem } from "@bondery/schemas";
import {
  connectionVersion,
  isPublicMcpUrl,
  latestConnections,
  mcpServerUrl,
  resolveSetupMode,
} from "@/lib/mcp/assistants";
import { buildConnectLink, readConnectLink } from "@/lib/mcp/connectLink";

const HOSTED = "https://api.usebondery.com/mcp";
const SELF_HOSTED = "https://crm.example.com/mcp";
const PRIVATE = "https://192.168.1.20/mcp";

function consent(overrides: Partial<McpConsentListItem>): McpConsentListItem {
  return {
    clientId: "https://claude.ai/oauth-client.json",
    clientName: "Claude",
    createdAt: "2026-12-01T10:00:00.000Z",
    id: "a",
    logoUri: null,
    scopes: ["mcp:read"],
    updatedAt: "2026-12-01T10:00:00.000Z",
    ...overrides,
  };
}

describe("mcpServerUrl", () => {
  it("adds the path once", () => {
    assert.equal(mcpServerUrl("https://api.usebondery.com//"), HOSTED);
  });
});

describe("isPublicMcpUrl", () => {
  for (const url of [HOSTED, SELF_HOSTED, "https://172.32.0.1/mcp", "https://[2606:4700::1]/mcp"]) {
    it(`accepts ${url}`, () => assert.equal(isPublicMcpUrl(url), true));
  }
  for (const url of [
    "http://crm.example.com/mcp",
    "https://localhost/mcp",
    "https://api.bondery.localhost/mcp",
    "https://nas.local/mcp",
    "https://api.usebondery.test/mcp",
    "https://bondery/mcp",
    "https://10.0.0.5/mcp",
    "https://100.100.1.1/mcp",
    "https://127.0.0.1/mcp",
    "https://172.16.0.1/mcp",
    PRIVATE,
    "https://[::1]/mcp",
    "https://[fd00::1]/mcp",
    "https://[fe80::1]/mcp",
  ]) {
    it(`rejects ${url}`, () => assert.equal(isPublicMcpUrl(url), false));
  }
});

describe("resolveSetupMode", () => {
  const computer = (mcpUrl: string) => ({ isMobileOs: false, mcpUrl });
  const phone = (mcpUrl: string) => ({ isMobileOs: true, mcpUrl });

  it("offers the Claude plugin only on hosted Bondery", () => {
    assert.equal(resolveSetupMode("claude", phone(HOSTED)), "plugin");
    assert.equal(resolveSetupMode("claude", computer(SELF_HOSTED)), "paste");
  });

  it("sends ChatGPT and Hermes to a computer", () => {
    assert.equal(resolveSetupMode("chatgpt", phone(HOSTED)), "computer");
    assert.equal(resolveSetupMode("hermes", phone(HOSTED)), "computer");
    assert.equal(resolveSetupMode("chatgpt", computer(HOSTED)), "paste");
    assert.equal(resolveSetupMode("hermes", computer(HOSTED)), "desktopApp");
    assert.equal(resolveSetupMode("grok", phone(HOSTED)), "paste");
  });

  it("stops cloud assistants on a private address, on a phone too", () => {
    assert.equal(resolveSetupMode("claude", computer(PRIVATE)), "unreachable");
    assert.equal(resolveSetupMode("chatgpt", phone(PRIVATE)), "unreachable");
    assert.equal(resolveSetupMode("hermes", computer(PRIVATE)), "desktopApp");
    assert.equal(resolveSetupMode("other", computer(PRIVATE)), "anyApp");
  });
});

describe("latestConnections", () => {
  it("keeps the last approval of each assistant", () => {
    const later = consent({ id: "b", updatedAt: "2027-01-01T10:00:00.000Z" });
    const latest = latestConnections([consent({}), later]);
    assert.equal(latest.get("claude"), later);
    assert.equal(latest.size, 1);
  });

  it("puts an unlisted or unknown app under other, whatever it calls itself", () => {
    const cursor = consent({ clientId: "https://cursor.com/client.json" });
    const impostor = consent({
      clientId: "https://evil.example/client.json",
      clientName: "Claude",
    });
    assert.deepEqual([...latestConnections([cursor]).keys()], ["other"]);
    assert.deepEqual([...latestConnections([impostor]).keys()], ["other"]);
  });

  it("gives a new version after a second approval of the same consent", () => {
    assert.notEqual(
      connectionVersion(consent({})),
      connectionVersion(consent({ updatedAt: "2027-01-01T10:00:00.000Z" })),
    );
  });
});

describe("connect link", () => {
  it("round-trips the assistant and leaves the rest of the address", () => {
    const href = buildConnectLink("https://app.example.com", "chatgpt");
    assert.equal(href, "https://app.example.com/app/settings/connections?connect=chatgpt");
    assert.deepEqual(readConnectLink(`${href}&x=1#ai-assistants`), {
      assistant: "chatgpt",
      cleanPath: "/app/settings/connections?x=1#ai-assistants",
    });
  });

  it("ignores an unknown value", () => {
    const { assistant } = readConnectLink("https://app.example.com/app?connect=toString");
    assert.equal(assistant, null);
  });
});
