/**
 * HTTPS client ids for MCP tests. A CIMD client id is the URL of its metadata
 * document. `registerTestCimdClient` stores that document for the auth fetch.
 */

import { registerCimdMetadataDocument } from "../lib/auth/cimd-metadata-fetch.js";

const TRAILING_SLASHES_PATTERN = /\/+$/u;
const MCP_TEST_CLIENT_ORIGIN = "https://mcp-test-client.usebondery.test";

function testRedirectUri(): string {
  const webappUrl = (process.env["BONDERY_PUBLIC_WEBAPP_URL"] ?? "").replace(
    TRAILING_SLASHES_PATTERN,
    "",
  );
  return `${webappUrl}/auth/oauth-callback`;
}

function mcpTestClientId(name: string): string {
  return `${MCP_TEST_CLIENT_ORIGIN}/oauth/${name}.json`;
}

function registerTestCimdClient(clientId: string, clientName: string): void {
  registerCimdMetadataDocument(clientId, {
    client_id: clientId,
    client_name: clientName,
    grant_types: ["authorization_code", "refresh_token"],
    redirect_uris: [testRedirectUri()],
    response_types: ["code"],
    token_endpoint_auth_method: "none",
  });
}

export { MCP_TEST_CLIENT_ORIGIN, mcpTestClientId, registerTestCimdClient };
