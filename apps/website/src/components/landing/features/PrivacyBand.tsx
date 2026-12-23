import { GITHUB_BRAND_COLOR, GITHUB_BRAND_HOVER } from "@bondery/branding";
import { SOCIAL_LINKS } from "@bondery/helpers";
import { ButtonLink, hrefAssert } from "@bondery/mantine-next";
import { Card, List, ListItem, Text, ThemeIcon } from "@mantine/core";
import { IconBook, IconBrandGithub, IconCheck } from "@tabler/icons-react";
import { getWebsiteLandingTranslations } from "@/lib/i18n/generated/hooks.server";
import { LockVisual } from "./lock3d/LockVisual";
import { Reveal } from "./Reveal";
import { SectionHeader } from "./SectionHeader";

const SELF_HOSTING_DOCS_HREF = "/docs/deploy/requirements";

/**
 * Privacy and ownership promise, with links to the source code and the self-hosting guide.
 */
export async function PrivacyBand() {
  const t = await getWebsiteLandingTranslations("PrivacyBand");

  /** Three points at most. More than that stops being scannable. */
  const privacyPoints = [
    t("Points.OpenSource"),
    t("Points.EuHosted"),
    t("Points.SelfHostOrExport"),
  ] as const;

  return (
    <Reveal>
      <Card
        padding={0}
        radius="lg"
        style={{
          backgroundColor: "light-dark(var(--mantine-color-white), var(--mantine-color-dark-7))",
        }}
        withBorder
      >
        <div className="grid grid-cols-1 items-center gap-10 p-6 md:p-10 lg:grid-cols-2 lg:gap-14 lg:p-14">
          <div className="flex flex-col gap-8">
            <SectionHeader align="left" title={t("Title")} />

            <List
              center
              icon={
                <ThemeIcon color="teal" radius="xl" size={22} variant="light">
                  <IconCheck size={14} stroke={2.5} />
                </ThemeIcon>
              }
              spacing="sm"
            >
              {privacyPoints.map((point) => (
                <ListItem key={point}>
                  <Text size="md">{point}</Text>
                </ListItem>
              ))}
            </List>

            <div className="flex flex-col gap-3 sm:flex-row">
              {/* GitHub-branded: the stored brand black, not the neutral default variant.
                  The CSS variables keep the hover state on-brand instead of primary purple. */}
              <ButtonLink
                href={SOCIAL_LINKS.github}
                leftSection={<IconBrandGithub size={18} />}
                rel="noopener noreferrer"
                size="md"
                styles={{
                  root: {
                    "--button-bg": GITHUB_BRAND_COLOR,
                    "--button-color": "#FFFFFF",
                    "--button-hover": GITHUB_BRAND_HOVER,
                    "--button-hover-color": "#FFFFFF",
                  },
                }}
                target="_blank"
              >
                {t("ViewOnGitHub")}
              </ButtonLink>
              <ButtonLink
                color="gray"
                href={hrefAssert(SELF_HOSTING_DOCS_HREF)}
                leftSection={<IconBook size={18} />}
                size="md"
                variant="subtle"
              >
                {t("SelfHostingGuide")}
              </ButtonLink>
            </div>
          </div>

          <div className="flex justify-center">
            <LockVisual />
          </div>
        </div>
      </Card>
    </Reveal>
  );
}
