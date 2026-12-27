import type { FirstPartyOAuthClients } from "@bondery/helpers/env/oauth-client-ids";

export function isOAuthClientMetadataUrl(clientId: string): boolean {
  try {
    const url = new URL(clientId);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

export function oauthClientHostname(clientId: string): string {
  try {
    return new URL(clientId).hostname;
  } catch {
    return clientId;
  }
}

export function isLoopbackOAuthHostname(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
}

export function redirectUriIsLoopback(redirectUri: string): boolean {
  return isLoopbackOAuthHostname(oauthClientHostname(redirectUri));
}

export function isFirstPartyOAuthClient(
  clientId: string,
  clients: FirstPartyOAuthClients,
): boolean {
  if (clients.webapp.length > 0 && clientId === clients.webapp) {
    return true;
  }
  if (clients.extension.length > 0 && clientId === clients.extension) {
    return true;
  }
  return clientId === clients.bridge;
}

export function resolveFirstPartyConsentClientName(
  clientId: string,
  options: FirstPartyOAuthClients & {
    bridgeName: string;
    chromeExtensionName: string;
    unknownName: string;
    webappName: string;
  },
): string {
  if (options.webapp.length > 0 && clientId === options.webapp) {
    return options.webappName;
  }
  if (options.extension.length > 0 && clientId === options.extension) {
    return options.chromeExtensionName;
  }
  if (clientId === options.bridge) {
    return options.bridgeName;
  }
  return options.unknownName;
}

/** The Bridge replaces the loopback warning with its own sign-in sentence. */
export function showsOAuthConsentLoopbackWarning(
  clientId: string,
  clients: FirstPartyOAuthClients,
  redirectUri: string,
): boolean {
  if (clientId === clients.bridge) {
    return false;
  }
  return redirectUriIsLoopback(redirectUri);
}

/** Host the consent page is served from. Never the host in the OAuth request. */
export function oauthConsentPageHost(pageOrigin: string): string {
  return new URL(pageOrigin).host;
}

/** Opaque client id or CIMD URL: prefer the registered name, then the metadata hostname. */
export function resolveThirdPartyConsentClientDisplay(
  clientId: string,
  fetchedName: string | null,
  unknownName: string,
): { hostname?: string; name: string } {
  const hostname = isOAuthClientMetadataUrl(clientId) ? oauthClientHostname(clientId) : undefined;
  if (fetchedName) {
    return hostname ? { hostname, name: fetchedName } : { name: fetchedName };
  }
  if (hostname) {
    return { hostname, name: hostname };
  }
  return { name: unknownName };
}

export function readOAuthPublicClientName(data: unknown): string | null {
  if (!data || typeof data !== "object") {
    return null;
  }

  const record = data as Record<string, unknown>;
  const nested = record["client"];
  if (nested && typeof nested === "object") {
    const client = nested as { client_name?: unknown; name?: unknown };
    const nestedName = client.client_name ?? client.name;
    if (typeof nestedName === "string" && nestedName.trim()) {
      return nestedName.trim();
    }
  }

  const name = record["client_name"] ?? record["name"];
  return typeof name === "string" && name.trim() ? name.trim() : null;
}
