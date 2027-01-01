import { BETTER_AUTH_BASE_PATH } from "@bondery/helpers/globals/paths";
import { fetchWithDeadline } from "@bondery/helpers/http/fetch-with-deadline";
import { SMALL_REQUEST_TIMEOUT_MS } from "@/lib/api/requestTimeouts";
import type { McpAccessLevel } from "./mcp-access";

const MCP_ALWAYS_GRANTED_SCOPES = ["openid", "profile", "email", "offline_access", "mcp:read"];

type OAuthConsentRedirectPayload = {
  redirect_to?: string;
  redirect_uri?: string;
  url?: string;
};

type OAuthConsentSubmission = {
  accept: boolean;
  apiBaseUrl: string;
  isMcp: boolean;
  oauthQuery: string;
  permission: McpAccessLevel;
  requestedScope: string;
};

function splitScopes(scope: string): string[] {
  return scope.split(" ").filter(Boolean);
}

/** The requested scopes that the chosen access level allows. */
function grantedMcpScope(requested: string[], permission: McpAccessLevel): string {
  const keep = new Set(MCP_ALWAYS_GRANTED_SCOPES);
  if (permission === "full") {
    keep.add("mcp:write");
  }
  return requested.filter((scope) => keep.has(scope)).join(" ");
}

function readRedirectUrl(data: unknown): string | null {
  if (!data || typeof data !== "object") {
    return null;
  }

  const candidate = data as OAuthConsentRedirectPayload;
  return candidate.redirect_uri ?? candidate.redirect_to ?? candidate.url ?? null;
}

/**
 * Sends the decision to the authorization server and returns where to go next.
 * The errors carry no server text, because the page shows a translated message.
 */
async function submitOAuthConsent({
  accept,
  apiBaseUrl,
  isMcp,
  oauthQuery,
  permission,
  requestedScope,
}: OAuthConsentSubmission): Promise<string> {
  const scope =
    accept && isMcp ? grantedMcpScope(splitScopes(requestedScope), permission) : undefined;
  const response = await fetchWithDeadline(
    `${apiBaseUrl}${BETTER_AUTH_BASE_PATH}/oauth2/consent`,
    {
      body: JSON.stringify({ accept, oauth_query: oauthQuery, scope }),
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      method: "POST",
    },
    { timeoutMs: SMALL_REQUEST_TIMEOUT_MS },
  );

  if (!response.ok) {
    throw new Error(`OAuth consent failed with HTTP ${response.status}`);
  }

  const redirectUrl = readRedirectUrl(await response.json());
  if (!redirectUrl) {
    throw new Error("OAuth consent response has no redirect URL");
  }
  return redirectUrl;
}

/**
 * Whether the browser leaves the page for this URL. An address such as `cursor://` opens an app
 * beside the browser, and the page stays.
 */
function redirectLeavesPage(redirectUrl: string): boolean {
  if (!URL.canParse(redirectUrl)) {
    return false;
  }
  const { protocol } = new URL(redirectUrl);
  return protocol === "https:" || protocol === "http:";
}

export { grantedMcpScope, readRedirectUrl, redirectLeavesPage, splitScopes, submitOAuthConsent };
