import { ButtonLink } from "@bondery/mantine-next";
import { PageContainer } from "@/components/page-container";
import { getWebsiteLandingTranslations } from "@/lib/i18n/generated/hooks.server";
import { hrefWebappLogin } from "@/lib/navigation/href/webapp";
import { Reveal } from "./features/Reveal";
import { SectionHeader } from "./features/SectionHeader";
import { PricingCard } from "./PricingCard";
import { LANDING_SECTION_IDS } from "./sectionIds";

export async function Pricing() {
  const t = await getWebsiteLandingTranslations("Pricing");
  const tRoot = await getWebsiteLandingTranslations();

  const freeFeatures = [
    t("Free.Features.Contacts"),
    t("Free.Features.History"),
    t("Free.Features.Reminders"),
  ] as const;

  const premiumFeatures = [
    t("Premium.Features.AiAssistant"),
    t("Premium.Features.SmartSearch"),
    t("Premium.Features.WritingCopilot"),
    t("Premium.Features.PrioritySupport"),
  ] as const;

  return (
    <PageContainer
      bg="var(--mantine-color-body)"
      fluid
      id={LANDING_SECTION_IDS.pricing}
      py={{
        base: "calc(var(--mantine-spacing-lg) * 2)",
        lg: "calc(var(--mantine-spacing-lg) * 3)",
      }}
    >
      <Reveal>
        <SectionHeader title={t("Title")} />
      </Reveal>

      <Reveal className="max-w-pricing mx-auto mt-12 w-full md:mt-16" delay={0.1}>
        <div className="grid grid-cols-1 items-stretch gap-6 md:grid-cols-2">
          <PricingCard
            action={
              <ButtonLink fullWidth href={hrefWebappLogin()} size="md" variant="default">
                {tRoot("GetStarted")}
              </ButtonLink>
            }
            features={freeFeatures}
            name={t("Free.Name")}
            price={t("Free.Price")}
            tagline={t("Free.Tagline")}
          />
          <PricingCard
            action={
              <ButtonLink fullWidth href={hrefWebappLogin()} size="md" variant="primary">
                {tRoot("GetStarted")}
              </ButtonLink>
            }
            featured
            features={premiumFeatures}
            name={t("Premium.Name")}
            period={t("Premium.Period")}
            price={t("Premium.Price")}
            tagline={t("Premium.Tagline")}
          />
        </div>
      </Reveal>
    </PageContainer>
  );
}
