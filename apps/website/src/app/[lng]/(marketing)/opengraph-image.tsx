import {
  createOgImageResponse,
  OG_IMAGE_CONTENT_TYPE,
  OG_SIZE,
  OgMarketing,
} from "@bondery/branding/og";
import { coerceSupportedLocale, DEFAULT_LOCALE } from "@bondery/schemas/locale";
import landing from "@bondery/translations/locales/en/platform/website/WebsiteLanding.json" with {
  type: "json",
};
import { generateI18nStaticParams } from "next-i18next/server";
import { getServerNamespaceTranslations } from "@/lib/i18n/createServerNamespaceHook";

type ImageProps = {
  params: Promise<{ lng: string }>;
};

export const alt = landing.Meta.HomeImageAlt;
export const contentType = OG_IMAGE_CONTENT_TYPE;
export const size = OG_SIZE;

/** Prerender one image per language, like the `[lng]` layout does for pages. */
export function generateStaticParams() {
  return generateI18nStaticParams();
}

/** Home preview in the page language. The headline is the hero title, so the card says what the page says. */
export default async function Image({ params }: ImageProps) {
  const { lng } = await params;
  const locale = coerceSupportedLocale(lng) ?? DEFAULT_LOCALE;
  const t = await getServerNamespaceTranslations("WebsiteLanding", locale, "Hero");
  return createOgImageResponse(<OgMarketing tagline={t("Title")} />);
}
