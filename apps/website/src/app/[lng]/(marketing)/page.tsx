import { formatMetadataTitle } from "@bondery/helpers";
import { SUPPORTED_LOCALES } from "@bondery/schemas/locale";
import type { Metadata } from "next";
import { getLocalizedPath } from "next-i18next";
import { CallToAction, Faq, Features, Hero, Pricing } from "@/components/landing";
import { notFoundMetadata } from "@/components/not-found-view";
import { routing } from "@/i18n.routing";
import { buildWebsiteFaqItems } from "@/lib/i18n/buildWebsiteFaqItems.server";
import { getWebsiteLandingTranslations } from "@/lib/i18n/generated/hooks.server";
import { resolveMarketingLocale } from "@/lib/i18n/resolveMarketingLocale.server";
import { JsonLd } from "@/lib/seo/json-ld";
import {
  buildLanguageAlternates,
  openGraphAlternateLocales,
  openGraphLocaleFor,
} from "@/lib/seo/locale-metadata";
import { getCspNonce } from "@/lib/seo/nonce";
import { buildFaqSchema } from "@/lib/seo/schemas/faq";

const JSON_LD_ID_FAQ = "schema-faq";

interface HomeProps {
  params: Promise<{ lng: string }>;
}

export async function generateMetadata({ params }: HomeProps): Promise<Metadata> {
  // An unknown path such as `/nope` also matches this route, with `nope` as the language.
  const { lng: segment } = await params;
  if (!(SUPPORTED_LOCALES as readonly string[]).includes(segment.toLowerCase())) {
    return notFoundMetadata;
  }

  const lng = await resolveMarketingLocale();
  const t = await getWebsiteLandingTranslations("Meta");
  const canonical = getLocalizedPath("/", lng, routing);
  const languages = buildLanguageAlternates("/");
  const description = t("SiteDescription");
  const title = t("SiteTitle");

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
      title: formatMetadataTitle(title),
      type: "website",
      url: canonical,
    },
    title,
    twitter: {
      card: "summary_large_image",
      description,
      title: formatMetadataTitle(title),
    },
  };
}

export default async function Home() {
  const nonce = await getCspNonce();
  const faqItems = await buildWebsiteFaqItems();

  return (
    <>
      <Hero />
      <Features />
      <Pricing />
      <Faq items={faqItems} />
      <JsonLd data={buildFaqSchema(faqItems)} id={JSON_LD_ID_FAQ} nonce={nonce} />
      <CallToAction />
    </>
  );
}
