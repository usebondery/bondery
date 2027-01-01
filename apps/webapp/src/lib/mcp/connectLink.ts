import { type AssistantId, isAssistantId } from "@/lib/mcp/assistants";
import { routeSettings } from "@/lib/navigation/route/settings";

const CONNECT_PARAM = "connect";

/** Link that opens the setup dialog at this assistant, for a person who goes on with a computer. */
function buildConnectLink(origin: string, assistant: AssistantId): string {
  const url = new URL(routeSettings("connections"), origin);
  url.searchParams.set(CONNECT_PARAM, assistant);
  return url.href;
}

/** The assistant of a setup link, and the address without it, so a reload does not open it again. */
function readConnectLink(href: string): { assistant: AssistantId | null; cleanPath: string } {
  const url = new URL(href);
  const value = url.searchParams.get(CONNECT_PARAM);
  url.searchParams.delete(CONNECT_PARAM);
  return {
    assistant: isAssistantId(value) ? value : null,
    cleanPath: `${url.pathname}${url.search}${url.hash}`,
  };
}

export { buildConnectLink, readConnectLink };
