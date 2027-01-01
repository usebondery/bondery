import {
  CHATGPT_PLUGINS_URL,
  CLAUDE_DIRECTORY_URL,
  GROK_CONNECTORS_URL,
  hermesInstallUrl,
} from "@bondery/helpers";
import type { KnownAssistantId, SetupMode } from "@/lib/mcp/assistants";

const CLAUDE_URL = "https://claude.ai/new";

/** The page where a person asks the first question. Hermes has no link that opens a chat. */
const CHAT_URLS: Partial<Record<KnownAssistantId, string>> = {
  chatgpt: "https://chatgpt.com/",
  claude: CLAUDE_URL,
  grok: "https://grok.com/",
};

/** The page, or the desktop app, where a person adds Bondery. */
function setupUrl(assistant: KnownAssistantId, mode: SetupMode, mcpUrl: string): string {
  switch (assistant) {
    case "claude":
      return mode === "plugin" ? CLAUDE_DIRECTORY_URL : CLAUDE_URL;
    case "chatgpt":
      return CHATGPT_PLUGINS_URL;
    case "grok":
      return GROK_CONNECTORS_URL;
    case "hermes":
      return hermesInstallUrl(mcpUrl);
    default: {
      const _exhaustive: never = assistant;
      return _exhaustive;
    }
  }
}

export { CHAT_URLS, setupUrl };
