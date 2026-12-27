import type { BridgeManifest } from "@bondery/schemas/bridge";

type Assert<T extends true> = T;

type ManifestClientId = BridgeManifest["oauth"]["clientId"];

type ClientIdEnvName = "BONDERY_PUBLIC_OAUTH_CLIENT_ID" | "BONDERY_PUBLIC_WEBAPP_OAUTH_CLIENT_ID";

function readEnv(name: ClientIdEnvName): string {
  return process.env[name]?.trim() ?? "";
}

/**
 * OAuth `client_id` of the Bondery Bridge.
 * A constant, not an env var: an installed binary cannot learn a per-server id.
 */
export const BRIDGE_OAUTH_CLIENT_ID = "bondery-bridge" as const;

export interface FirstPartyOAuthClients {
  /** Bridge client. Always {@link BRIDGE_OAUTH_CLIENT_ID}. */
  bridge: typeof BRIDGE_OAUTH_CLIENT_ID;
  /** Chrome extension client. `BONDERY_PUBLIC_OAUTH_CLIENT_ID`, or empty when unset. */
  extension: string;
  /** Webapp BFF client. `BONDERY_PUBLIC_WEBAPP_OAUTH_CLIENT_ID`, or empty when unset. */
  webapp: string;
}

/**
 * The manifest advertises the same Bridge client id this module exports.
 * Fails the helpers build when the two literals drift.
 */
export type BridgeOAuthClientIdMatchesManifest = Assert<
  [typeof BRIDGE_OAUTH_CLIENT_ID] extends [ManifestClientId]
    ? [ManifestClientId] extends [typeof BRIDGE_OAUTH_CLIENT_ID]
      ? true
      : false
    : false
>;

/** Webapp and extension ids come from env. The Bridge id is {@link BRIDGE_OAUTH_CLIENT_ID}. */
export function resolveFirstPartyOAuthClients(): FirstPartyOAuthClients {
  return {
    bridge: BRIDGE_OAUTH_CLIENT_ID,
    extension: readEnv("BONDERY_PUBLIC_OAUTH_CLIENT_ID"),
    webapp: readEnv("BONDERY_PUBLIC_WEBAPP_OAUTH_CLIENT_ID"),
  };
}

/**
 * First-party OAuth clients must not share a client id.
 * The Chrome extension is a public PKCE client, the webapp is a confidential
 * BFF client, and the Bridge is a public native client.
 */
export function assertDistinctFirstPartyOAuthClientIds(): void {
  const { bridge, extension, webapp } = resolveFirstPartyOAuthClients();
  const ids = [
    ["BONDERY_PUBLIC_OAUTH_CLIENT_ID", extension],
    ["BONDERY_PUBLIC_WEBAPP_OAUTH_CLIENT_ID", webapp],
    ["BRIDGE_OAUTH_CLIENT_ID", bridge],
  ] as const;
  const seen = new Map<string, string>();
  for (const [name, value] of ids) {
    if (value.length === 0) {
      continue;
    }
    const previous = seen.get(value);
    if (previous !== undefined) {
      throw new Error(
        `${previous} and ${name} must be distinct. The Chrome extension is a public PKCE client, the webapp is a confidential BFF client, and the Bridge is a public native client.`,
      );
    }
    seen.set(value, name);
  }
}
