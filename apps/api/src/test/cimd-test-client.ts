/**
 * MCP clients for tests. A CIMD client id is the HTTPS URL of a metadata document, and Better Auth
 * fetches that document at sign-in. These helpers serve the document from memory.
 */
import { setClientMetadataFetchForTests } from "../lib/auth/client-metadata-fetch.js";

const documents = new Map<string, string>();

/** A valid CIMD client id. Better Auth refuses hosts that are not public, such as `.test`. */
export function cimdTestClientId(name: string): string {
  return `https://mcp-client.example.com/${name}/client.json`;
}

/** Serve the metadata document of one client. Any other URL answers 404. */
export function serveCimdDocument(clientId: string, redirectUri: string): void {
  documents.set(
    clientId,
    JSON.stringify({
      client_id: clientId,
      client_name: "MCP test client",
      grant_types: ["authorization_code", "refresh_token"],
      redirect_uris: [redirectUri],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    }),
  );
  setClientMetadataFetchForTests(async (url) => {
    const body = documents.get(String(url));
    return body === undefined
      ? new Response(null, { status: 404 })
      : new Response(body, { headers: { "content-type": "application/json" } });
  });
}
