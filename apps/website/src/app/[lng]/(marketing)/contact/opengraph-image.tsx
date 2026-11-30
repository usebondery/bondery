import { OgTitled } from "@bondery/branding/og";
import { getWebsiteLandingTranslations } from "@/lib/i18n/generated/hooks.server";
import { createOgImageResponse, OG_IMAGE_CONTENT_TYPE } from "@/lib/og/imageResponse";

const tMeta = await getWebsiteLandingTranslations("Meta");
export const alt = tMeta("ContactTitle");
export const contentType = OG_IMAGE_CONTENT_TYPE;
export const size = { height: 630, width: 1200 };

export default async function Image() {
  const t = await getWebsiteLandingTranslations("Meta");
  return createOgImageResponse(<OgTitled title={t("ContactTitle")} />);
}
