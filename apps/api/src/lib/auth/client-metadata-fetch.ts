/**
 * Fetches the metadata document of an MCP client (CIMD). The client id is the document URL, so
 * the caller picks the address: Better Auth's Node transport refuses every non-public host.
 */
import { fetchClientMetadataResource } from "@better-auth/cimd/node";

type ClientMetadataFetch = typeof fetchClientMetadataResource;

let fetchForTests: ClientMetadataFetch | null = null;

/** Test hook: serve documents without the network. `null` restores the real transport. */
export function setClientMetadataFetchForTests(fetch: ClientMetadataFetch | null): void {
  if (process.env["NODE_ENV"] === "production") {
    throw new Error("setClientMetadataFetchForTests is not available in production");
  }
  fetchForTests = fetch;
}

export const fetchClientMetadata: ClientMetadataFetch = (...args) =>
  (fetchForTests ?? fetchClientMetadataResource)(...args);
