import { AnthropicIcon } from "@bondery/branding/react";
import { CLAUDE_DIRECTORY_URL } from "@bondery/helpers";
import { LinkCard } from "@bondery/mantine-next";
import docs from "@bondery/translations/locales/en/platform/website/WebsiteDocs.json" with {
  type: "json",
};

/** Tile that opens the Bondery connector in Claude's directory. The URL is shared with the landing page. */
export function ClaudeConnector() {
  return (
    <LinkCard
      description={docs.ClaudeConnector.Description}
      external
      href={CLAUDE_DIRECTORY_URL}
      icon={<AnthropicIcon size={18} />}
      title={docs.ClaudeConnector.Title}
    />
  );
}
