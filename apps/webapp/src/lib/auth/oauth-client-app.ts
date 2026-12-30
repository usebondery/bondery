import type { SignInArtApp } from "@bondery/branding/react";

const APP_BY_CLIENT_HOST: ReadonlyMap<string, SignInArtApp> = new Map([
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
export function resolveOAuthClientApp(clientId: string): SignInArtApp | undefined {
  if (!URL.canParse(clientId)) {
    return;
  }
  const { hostname, protocol } = new URL(clientId);
  return protocol === "https:"
    ? APP_BY_CLIENT_HOST.get(hostname.replace(WWW_PREFIX_RE, ""))
    : undefined;
}
