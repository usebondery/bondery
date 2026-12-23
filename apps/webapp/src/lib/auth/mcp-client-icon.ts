import { faviconUrlForHost, linkHostname } from "@bondery/mantine-next";

/** Client hosts that only serve the client document, and the product host that has the favicon. */
const FAVICON_HOST_BY_CLIENT_HOST: ReadonlyMap<string, string> = new Map([
  // Gemini.
  ["accountlinking.google.com", "gemini.google.com"],
  // Hermes Agent, before it moved to its own domain.
  ["nousresearch.github.io", "hermesagent.com"],
]);

/**
 * Favicon of a connected assistant.
 *
 * The `client_id` host comes first, because the API fetched the client document from it. The logo
 * host is often a bare CDN (ChatGPT, Gemini), and the favicon service answers those with a grey
 * placeholder that still loads as an image, so no `onError` fires.
 */
export function mcpClientFaviconUrl(clientId: string, logoUri: string | null): string | null {
  const clientHost = linkHostname(clientId);
  if (clientHost) {
    return faviconUrlForHost(FAVICON_HOST_BY_CLIENT_HOST.get(clientHost) ?? clientHost);
  }
  const logoHost = logoUri ? linkHostname(logoUri) : null;
  return logoHost ? faviconUrlForHost(logoHost) : null;
}
