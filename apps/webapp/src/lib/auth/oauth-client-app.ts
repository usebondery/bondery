import type { ConnectAppName } from "@bondery/branding/react";

/** What the picture of the connect page shows for the client. */
type ConnectApp = ConnectAppName | "browser-extension";

const APP_BY_CLIENT_HOST: ReadonlyMap<string, ConnectAppName> = new Map([
  ["accountlinking.google.com", "gemini"],
  ["chatgpt.com", "chatgpt"],
  ["claude.ai", "claude"],
  ["claude.com", "claude"],
  ["cursor.com", "cursor"],
  ["gemini.google.com", "gemini"],
  ["grok.com", "grok"],
  ["hermesagent.com", "hermes"],
  ["mistral.ai", "mistral"],
  // Hermes Agent, before it moved to its own domain.
  ["nousresearch.github.io", "hermes"],
  ["openai.com", "chatgpt"],
  ["perplexity.ai", "perplexity"],
  ["vscode.dev", "vscode"],
  ["x.ai", "grok"],
]);
const WWW_PREFIX_RE = /^www\./u;

/**
 * The app behind an OAuth client, for its logo.
 *
 * Only the host of the `client_id` counts, because the API fetched the client document from it.
 * A client chooses its own name and logo, so those must never select a brand: any app could then
 * look like Claude on the page where a person gives it access.
 */
function resolveOAuthClientApp(
  clientId: string,
  chromeExtensionClientId: string,
): ConnectApp | undefined {
  if (clientId !== "" && clientId === chromeExtensionClientId) {
    return "browser-extension";
  }
  if (!URL.canParse(clientId)) {
    return;
  }
  const { hostname, protocol } = new URL(clientId);
  return protocol === "https:"
    ? APP_BY_CLIENT_HOST.get(hostname.replace(WWW_PREFIX_RE, ""))
    : undefined;
}

export { type ConnectApp, resolveOAuthClientApp };
