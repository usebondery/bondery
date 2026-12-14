import { formatMetadataTitle } from "@bondery/helpers";
import type { Metadata } from "next";
import { getLocalizedPath } from "next-i18next";
import { Contact, Team } from "@/components/landing";
import { routing } from "@/i18n.routing";
import { getWebsiteLandingTranslations } from "@/lib/i18n/generated/hooks.server";
import { resolveMarketingLocale } from "@/lib/i18n/resolveMarketingLocale.server";
import {
  buildLanguageAlternates,
  openGraphAlternateLocales,
  openGraphLocaleFor,
} from "@/lib/seo/locale-metadata";

export async function generateMetadata(): Promise<Metadata> {
  const lng = await resolveMarketingLocale();
  const t = await getWebsiteLandingTranslations("Meta");
  const canonical = getLocalizedPath("/contact", lng, routing);
  const languages = buildLanguageAlternates("/contact");
  const description = t("ContactDescription");
  const title = formatMetadataTitle(t("ContactTitle"));

  return {
    alternates: {
      canonical,
      languages,
    },
    description,
    openGraph: {
      alternateLocale: openGraphAlternateLocales(lng),
      description,
      locale: openGraphLocaleFor(lng),
      title,
      type: "website",
      url: canonical,
    },
    title: t("ContactTitle"),
    twitter: {
      card: "summary_large_image",
      description,
      title,
    },
  };
}

export default function ContactPage() {
  return (
    <>
      <Contact />
      <Team />
    </>
  );
}
