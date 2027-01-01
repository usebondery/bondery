import { WEBSITE_ROUTES } from "@bondery/helpers";
import { ButtonLink } from "@bondery/mantine-next";
import { Stack, Text, Title } from "@mantine/core";
import { IconHome, IconMail } from "@tabler/icons-react";
import type { Metadata } from "next";
import { UnansweredChat } from "@/components/not-found/UnansweredChat";
import { PageContainer } from "@/components/page-container";
import { PageTopSpacer } from "@/components/page-top-spacer";
import { getWebsiteNotFoundTranslations } from "@/lib/i18n/generated/hooks.server";
import { routeAssert } from "@/lib/navigation/route/assert";

const BUTTON_ICON_SIZE = 20;

/**
 * Metadata for the English-only root `not-found.tsx` (no request locale).
 * Localized routes use `generateMetadata` with `getWebsiteNotFoundTranslations`.
 */
export const notFoundMetadata: Metadata = {
  description: "The page you are looking for does not exist.",
  robots: {
    follow: false,
    index: false,
  },
  title: "Page Not Found",
};

/** The browser tab says plainly that the page is not found. The joke is on the page itself. */
export async function NotFoundView() {
  const t = await getWebsiteNotFoundTranslations();

  return (
    <PageContainer pb="xl" size="sm">
      <PageTopSpacer />
      <Stack align="center" gap="xl" justify="center" mih="60vh">
        <UnansweredChat greeting={t("Greeting")} receipt={t("Read")} />
        <Stack align="center" gap="xs" maw="28rem">
          <Title order={1} size="h2" ta="center" textWrap="balance">
            {t("Heading")}
          </Title>
          <Text c="dimmed" style={{ textWrap: "balance" }} ta="center">
            {t("Text")}
          </Text>
        </Stack>
        <Stack gap="sm">
          <ButtonLink
            href={routeAssert(WEBSITE_ROUTES.HOME)}
            leftSection={<IconHome size={BUTTON_ICON_SIZE} />}
            radius="xl"
            size="md"
          >
            {t("BackToHome")}
          </ButtonLink>
          <ButtonLink
            href={routeAssert(WEBSITE_ROUTES.CONTACT)}
            leftSection={<IconMail size={BUTTON_ICON_SIZE} />}
            radius="xl"
            size="md"
            variant="outline"
          >
            {t("ContactUs")}
          </ButtonLink>
        </Stack>
      </Stack>
    </PageContainer>
  );
}
