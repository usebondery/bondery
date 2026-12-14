import { createOgImageResponse, OgTitled } from "@bondery/branding/og";
import legal from "@bondery/translations/locales/en/platform/website/WebsiteLegal.json" with {
  type: "json",
};

type LegalOgSlug = "privacy" | "security" | "terms";

/** Titles come from the catalog, not from `legalDocuments`: that would bundle the MDX into the image route. */
export const LEGAL_OG_TITLES: Record<LegalOgSlug, string> = {
  privacy: legal.Documents.Privacy.Title,
  security: legal.Documents.Security.Title,
  terms: legal.Documents.Terms.Title,
};

/** The OG image of one legal page: the document title on the titled card. */
export function createLegalOgImage(slug: LegalOgSlug) {
  return createOgImageResponse(<OgTitled title={LEGAL_OG_TITLES[slug]} />);
}
