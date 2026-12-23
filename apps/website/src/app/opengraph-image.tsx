import {
  createOgImageResponse,
  OG_DEFAULT_TAGLINE,
  OG_IMAGE_CONTENT_TYPE,
  OG_SIZE,
  OgMarketing,
} from "@bondery/branding/og";
import landing from "@bondery/translations/locales/en/platform/website/WebsiteLanding.json" with {
  type: "json",
};

export const alt = landing.Meta.HomeImageAlt;
export const contentType = OG_IMAGE_CONTENT_TYPE;
export const size = OG_SIZE;

/** Default preview for any page that has no `opengraph-image` file of its own. */
export default function Image() {
  return createOgImageResponse(<OgMarketing tagline={OG_DEFAULT_TAGLINE} />);
}
