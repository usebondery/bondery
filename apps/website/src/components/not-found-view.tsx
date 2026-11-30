import { ButtonLink, hrefAssert } from "@bondery/mantine-next";
import { Container, Stack, Text, Title } from "@mantine/core";
import { IconHome } from "@tabler/icons-react";
import type { Metadata } from "next";
import { PageTopSpacer } from "@/components/page-top-spacer";
import { getWebsiteNotFoundTranslations } from "@/lib/i18n/generated/hooks.server";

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

export async function NotFoundView() {
  const t = await getWebsiteNotFoundTranslations();

  return (
    <Container pb="xl" size="sm">
      <PageTopSpacer />
      <Stack align="center" gap="xl" justify="center" style={{ minHeight: "60vh" }}>
        <Stack align="center" gap="md">
          <Title order={1} ta="center">
            {t("Title")}
          </Title>
          <Text c="dimmed" size="lg" ta="center">
            {t("Description")}
          </Text>
        </Stack>
        <ButtonLink href={hrefAssert("/")} leftSection={<IconHome size={20} />} size="lg">
          {t("BackToHome")}
        </ButtonLink>
      </Stack>
    </Container>
  );
}
