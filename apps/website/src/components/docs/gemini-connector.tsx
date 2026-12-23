import { BrandIcon } from "@bondery/branding";
import { geminiConnectorUrl } from "@bondery/helpers";
import { API_ROUTES } from "@bondery/helpers/globals/paths";
import { LinkCard } from "@bondery/mantine-next";
import docs from "@bondery/translations/locales/en/platform/website/WebsiteDocs.json" with {
  type: "json",
};
import { apiUrl } from "@/lib/api-url";

/** Tile that opens Gemini's connector form with this deployment's MCP URL filled in. */
export function GeminiConnector() {
  return (
    <LinkCard
      description={docs.GeminiConnector.Description}
      external
      href={geminiConnectorUrl(apiUrl(API_ROUTES.MCP))}
      icon={<BrandIcon name="gemini" size={18} />}
      title={docs.GeminiConnector.Title}
    />
  );
}
