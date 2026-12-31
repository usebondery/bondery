import { ButtonLink } from "@bondery/mantine-next";
import { Card, Stack, Title } from "@mantine/core";
import { IconArrowUpRight } from "@tabler/icons-react";
import { PageContainer } from "@/components/page-container";
import { getWebsiteLandingTranslations } from "@/lib/i18n/generated/hooks.server";
import { hrefWebappLogin } from "@/lib/navigation/href/webapp";

export async function CallToAction() {
  const t = await getWebsiteLandingTranslations("Cta");

  return (
    <PageContainer
      bg="var(--mantine-color-body)"
      fluid
      py={{
        base: "calc(var(--mantine-spacing-lg) * 4)",
        lg: "calc(var(--mantine-spacing-lg) * 6)",
        xs: "calc(var(--mantine-spacing-lg) * 5)",
      }}
    >
      <Card
        bg="var(--mantine-primary-color-filled)"
        display="flex"
        maw="72rem"
        mih={400}
        mx="auto"
        p="xl"
        style={{ alignItems: "center", justifyContent: "center" }}
      >
        <Stack align="center" flex={1} gap="3rem" h="100%" justify="center" maw="80%" p="xl">
          <Title c="white" display="inline" fw="bold" fz="1.875rem" order={2} ta="center">
            {t("Title")}
          </Title>
          <ButtonLink
            href={hrefWebappLogin()}
            radius="xl"
            rightSection={<IconArrowUpRight />}
            size="lg"
            variant="white"
          >
            {t("Button")}
          </ButtonLink>
        </Stack>
      </Card>
    </PageContainer>
  );
}
