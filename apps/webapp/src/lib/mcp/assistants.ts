import { HOSTED_MCP_URL } from "@bondery/helpers";
import type { McpConsentListItem } from "@bondery/schemas";
import { resolveOAuthClientApp } from "@/lib/auth/oauth-client-app";

/** The assistants of the setup dialog, in the order of its list. `other` is every other app. */
const ASSISTANT_IDS = ["claude", "chatgpt", "grok", "hermes", "other"] as const;

const ASSISTANT_ID_SET = new Set<string | null>(ASSISTANT_IDS);

type AssistantId = (typeof ASSISTANT_IDS)[number];
type KnownAssistantId = Exclude<AssistantId, "other">;

/** Product names. They are the same in every language. */
const ASSISTANT_NAMES: Record<KnownAssistantId, string> = {
  chatgpt: "ChatGPT",
  claude: "Claude",
  grok: "Grok",
  hermes: "Hermes",
};

/** These connect from their own servers, so they need an address on the internet. */
const CLOUD_ASSISTANTS = new Set<AssistantId>(["claude", "chatgpt", "grok"]);

/** These can add a server only on a computer. */
const COMPUTER_ASSISTANTS = new Set<AssistantId>(["chatgpt", "hermes"]);

/**
 * How a person connects an assistant on this device:
 * - `plugin`: install the Bondery plugin, which knows the address of hosted Bondery
 * - `paste`: paste the MCP URL in the assistant
 * - `desktopApp`: a link opens the desktop app with Bondery filled in
 * - `anyApp`: paste the MCP URL in an app that we do not know
 * - `computer`: go on with a computer
 * - `unreachable`: the assistant cannot reach this address
 */
type SetupMode = StepsMode | "computer" | "unreachable";
/** The modes that have steps to do on this device. */
type StepsMode = "anyApp" | "desktopApp" | "paste" | "plugin";

const TRAILING_SLASHES_RE = /\/+$/u;
/** Names that no public DNS server knows. `.test` is reserved, and local development uses it. */
const PRIVATE_SUFFIX_RE = /\.(?:home|internal|lan|local|localhost|test)$/u;
const PRIVATE_IPV4_RE =
  /^(?:0|10|127|169\.254|192\.168|172\.(?:1[6-9]|2\d|3[01])|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7]))\./u;
/** Loopback, unique local and link-local addresses. `URL` keeps the brackets. */
const PRIVATE_IPV6_RE = /^\[(?:::1?\]|f[cd]|fe[89ab])/u;

function isAssistantId(value: string | null): value is AssistantId {
  return ASSISTANT_ID_SET.has(value);
}

function mcpServerUrl(apiBaseUrl: string): string {
  return `${apiBaseUrl.replace(TRAILING_SLASHES_RE, "")}/mcp`;
}

/** Whether a service on the internet can open this address, as far as the address itself tells. */
function isPublicMcpUrl(mcpUrl: string): boolean {
  const { hostname, protocol } = new URL(mcpUrl);
  if (protocol !== "https:") {
    return false;
  }
  if (hostname.startsWith("[")) {
    return !PRIVATE_IPV6_RE.test(hostname);
  }
  return (
    hostname.includes(".") && !PRIVATE_SUFFIX_RE.test(hostname) && !PRIVATE_IPV4_RE.test(hostname)
  );
}

function resolveSetupMode(
  assistant: AssistantId,
  { isMobileOs, mcpUrl }: { isMobileOs: boolean; mcpUrl: string },
): SetupMode {
  if (CLOUD_ASSISTANTS.has(assistant) && !isPublicMcpUrl(mcpUrl)) {
    return "unreachable";
  }
  if (isMobileOs && COMPUTER_ASSISTANTS.has(assistant)) {
    return "computer";
  }
  if (assistant === "other") {
    return "anyApp";
  }
  if (assistant === "hermes") {
    return "desktopApp";
  }
  return assistant === "claude" && mcpUrl === HOSTED_MCP_URL ? "plugin" : "paste";
}

/** The list entry of a connected client. Only its `client_id` counts, never its own name. */
function assistantOfClient(clientId: string): AssistantId {
  const app = resolveOAuthClientApp(clientId, "") ?? null;
  return isAssistantId(app) ? app : "other";
}

/** The connection of each assistant that was approved last. */
function latestConnections(
  consents: readonly McpConsentListItem[],
): ReadonlyMap<AssistantId, McpConsentListItem> {
  const latest = new Map<AssistantId, McpConsentListItem>();
  for (const consent of consents) {
    const assistant = assistantOfClient(consent.clientId);
    const current = latest.get(assistant);
    if (!current || Date.parse(consent.updatedAt) > Date.parse(current.updatedAt)) {
      latest.set(assistant, consent);
    }
  }
  return latest;
}

/**
 * Changes with each approval. A second approval of the same client updates the same consent, so
 * its id alone does not show that something happened.
 */
function connectionVersion({ id, updatedAt }: McpConsentListItem): string {
  return `${id}:${updatedAt}`;
}

export {
  ASSISTANT_IDS,
  ASSISTANT_NAMES,
  type AssistantId,
  connectionVersion,
  isAssistantId,
  isPublicMcpUrl,
  type KnownAssistantId,
  latestConnections,
  mcpServerUrl,
  resolveSetupMode,
  type SetupMode,
  type StepsMode,
};
