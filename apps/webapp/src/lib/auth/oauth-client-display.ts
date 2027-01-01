import { BETTER_AUTH_BASE_PATH } from "@bondery/helpers/globals/paths";
import { fetchWithDeadline } from "@bondery/helpers/http/fetch-with-deadline";
import { SMALL_REQUEST_TIMEOUT_MS } from "@/lib/api/requestTimeouts";
import {
  isFirstPartyOAuthClient,
  readOAuthPublicClientName,
  resolveFirstPartyConsentClientName,
  resolveThirdPartyConsentClientDisplay,
} from "./oauth-consent-client";

const MAX_CLIENT_NAME_LENGTH = 60;

type OAuthFirstPartyClientIds = {
  chromeExtensionClientId: string;
  webappClientId: string;
};

type OAuthClientDisplayNames = {
  chromeExtensionName: string;
  unknownName: string;
  webappName: string;
};

type OAuthClientDisplay = {
  hostname?: string;
  name: string;
};

type OAuthClientLookup = {
  apiBaseUrl: string;
  clientId: string;
  firstPartyIds: OAuthFirstPartyClientIds;
  names: OAuthClientDisplayNames;
  oauthQuery: string;
};

/** The client chooses its own name, so a very long one must not push the choices off the screen. */
function truncateOAuthClientName(name: string): string {
  // Split by code point, so that the cut does not break an emoji in two.
  const characters = Array.from(name);
  if (characters.length <= MAX_CLIENT_NAME_LENGTH) {
    return name;
  }
  return `${characters.slice(0, MAX_CLIENT_NAME_LENGTH).join("").trimEnd()}…`;
}

/** Name that is known without a request. Null for a third-party client. */
function resolveFirstPartyOAuthClientName(
  clientId: string,
  firstPartyIds: OAuthFirstPartyClientIds,
  names: OAuthClientDisplayNames,
): string | null {
  if (!isFirstPartyOAuthClient(clientId, firstPartyIds)) {
    return null;
  }
  return resolveFirstPartyConsentClientName(clientId, { ...firstPartyIds, ...names });
}

async function fetchOAuthPublicClientName(
  apiBaseUrl: string,
  clientId: string,
  oauthQuery: string,
): Promise<string | null> {
  try {
    const prelogin = await fetchWithDeadline(
      `${apiBaseUrl}${BETTER_AUTH_BASE_PATH}/oauth2/public-client-prelogin`,
      {
        body: JSON.stringify({ client_id: clientId, oauth_query: oauthQuery }),
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        method: "POST",
      },
      { timeoutMs: SMALL_REQUEST_TIMEOUT_MS },
    );
    if (prelogin.ok) {
      return readOAuthPublicClientName(await prelogin.json());
    }
  } catch {
    // Session GET is the fallback when prelogin is unavailable.
  }

  try {
    const publicClient = await fetchWithDeadline(
      `${apiBaseUrl}${BETTER_AUTH_BASE_PATH}/oauth2/public-client?client_id=${encodeURIComponent(clientId)}`,
      { credentials: "include" },
      { timeoutMs: SMALL_REQUEST_TIMEOUT_MS },
    );
    if (publicClient.ok) {
      return readOAuthPublicClientName(await publicClient.json());
    }
  } catch {
    // Without a name the caller shows the hostname or the unknown-client text.
    return null;
  }

  return null;
}

/** Name and hostname to show for the client of an authorization request. */
async function resolveOAuthClientDisplay({
  apiBaseUrl,
  clientId,
  firstPartyIds,
  names,
  oauthQuery,
}: OAuthClientLookup): Promise<OAuthClientDisplay> {
  const firstPartyName = resolveFirstPartyOAuthClientName(clientId, firstPartyIds, names);
  if (firstPartyName !== null) {
    return { name: firstPartyName };
  }

  const fetchedName = await fetchOAuthPublicClientName(apiBaseUrl, clientId, oauthQuery);
  const display = resolveThirdPartyConsentClientDisplay(clientId, fetchedName, names.unknownName);
  return { ...display, name: truncateOAuthClientName(display.name) };
}

export {
  type OAuthClientDisplay,
  type OAuthClientDisplayNames,
  type OAuthFirstPartyClientIds,
  resolveFirstPartyOAuthClientName,
  resolveOAuthClientDisplay,
  truncateOAuthClientName,
};
