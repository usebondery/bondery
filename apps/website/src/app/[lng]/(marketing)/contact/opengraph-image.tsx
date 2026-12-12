import { OgTitled } from "@bondery/branding/og";
import { coerceSupportedLocale, DEFAULT_LOCALE } from "@bondery/schemas/locale";
import landing from "@bondery/translations/locales/en/platform/website/WebsiteLanding.json" with {
  type: "json",
};
import { getServerNamespaceTranslations } from "@/lib/i18n/createServerNamespaceHook";
import { createOgImageResponse, OG_IMAGE_CONTENT_TYPE } from "@/lib/og/imageResponse";

const alt = landing.Meta.ContactTitle;
const contentType = OG_IMAGE_CONTENT_TYPE;
const size = { height: 630, width: 1200 };

type ImageProps = {
  params: Promise<{ lng: string }>;
};

async function Image({ params }: ImageProps) {
  const { lng } = await params;
  const locale = coerceSupportedLocale(lng) ?? DEFAULT_LOCALE;
  const t = await getServerNamespaceTranslations("WebsiteLanding", locale, "Meta");
  return createOgImageResponse(<OgTitled title={t("ContactTitle")} />);
}

export { alt, contentType, size };
export default Image;
