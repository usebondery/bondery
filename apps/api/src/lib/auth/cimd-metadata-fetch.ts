import { fetchClientMetadataResource as fetchPinnedClientMetadata } from "@better-auth/cimd/node";

/**
 * In-process CIMD documents. A registered URL is returned here.
 * Every other URL uses the pinned-DNS fetch from `@better-auth/cimd/node`.
 */

const documents = new Map<string, string>();

function metadataRequestUrl(input: RequestInfo | URL): string {
  if (typeof input === "string") {
    return input;
  }
  if (input instanceof URL) {
    return input.href;
  }
  return input.url;
}

function fetchBonderyClientMetadataResource(
  input: RequestInfo | URL,
  init?: RequestInit,
): ReturnType<typeof fetchPinnedClientMetadata> {
  const body = documents.get(metadataRequestUrl(input));
  if (body !== undefined) {
    return new Response(body, {
      headers: { "content-type": "application/json" },
      status: 200,
    });
  }
  return fetchPinnedClientMetadata(input, init);
}

function registerCimdMetadataDocument(
  clientIdUrl: string,
  document: Record<string, unknown>,
): void {
  documents.set(clientIdUrl, JSON.stringify(document));
}

export { fetchBonderyClientMetadataResource, registerCimdMetadataDocument };
