import { Container } from "@mantine/core";
import { getWebsiteLandingTranslations } from "@/lib/i18n/generated/hooks.server";
import { FeatureBento } from "./features/FeatureBento";
import { PrivacyBand } from "./features/PrivacyBand";
import { SectionHeader } from "./features/SectionHeader";
import { LANDING_SECTION_IDS } from "./sectionIds";

/**
 * Landing page features: the feature tiles and the privacy promise.
 */
export async function Features() {
  const t = await getWebsiteLandingTranslations("Features");

  return (
    <section
      aria-labelledby="features-title"
      className="scroll-mt-header-sticky-bottom"
      id={LANDING_SECTION_IDS.features}
      style={{
        backgroundColor: "light-dark(var(--mantine-color-gray-0), var(--mantine-color-dark-8))",
      }}
    >
      <Container py={{ base: 64, md: 112 }} size="xl">
        <div className="flex flex-col gap-12 md:gap-16">
          <SectionHeader title={t("Title")} titleId="features-title" />
          <FeatureBento />
          <PrivacyBand />
        </div>
      </Container>
    </section>
  );
}
