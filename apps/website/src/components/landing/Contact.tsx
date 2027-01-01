import { SOCIAL_LINKS, SUPPORT_EMAIL } from "@bondery/helpers";
import { AnchorLink, type AppHref } from "@bondery/mantine-next";
import { Group, Paper, Stack, Text, ThemeIcon, Title } from "@mantine/core";
import { IconBrandDiscord, IconBrandReddit, IconMail } from "@tabler/icons-react";
import { PageContainer } from "@/components/page-container";
import { PageTopSpacer } from "@/components/page-top-spacer";
import { getWebsiteLandingTranslations } from "@/lib/i18n/generated/hooks.server";

export async function Contact() {
  const t = await getWebsiteLandingTranslations("Contact");

  const contactMethods: {
    color: string;
    href: AppHref;
    icon: typeof IconMail;
    target: string | undefined;
    text: string;
  }[] = [
    {
      color: "violet",
      href: `mailto:${SUPPORT_EMAIL}`,
      icon: IconMail,
      target: undefined,
      text: SUPPORT_EMAIL,
    },
    {
      color: "indigo",
      href: SOCIAL_LINKS.discord,
      icon: IconBrandDiscord,
      target: "_blank",
      text: t("Discord"),
    },
    {
      color: "orange",
      href: SOCIAL_LINKS.reddit,
      icon: IconBrandReddit,
      target: "_blank",
      text: t("Reddit"),
    },
  ];

  return (
    <PageContainer size="md">
      <PageTopSpacer />
      <Stack align="center" gap="xl">
        <Stack align="center" gap="md">
          <Title order={1} size="h1" ta="center">
            {t("Title")}
          </Title>
          <Text c="dimmed" maw={600} size="lg" ta="center">
            {t("Subtitle")}
          </Text>
        </Stack>

        <Paper
          className="card-scale-effect"
          maw={500}
          p="xl"
          radius="lg"
          shadow="sm"
          w="100%"
          withBorder
        >
          <Stack gap="lg">
            {contactMethods.map((method) => (
              <Group gap="md" key={method.text}>
                <ThemeIcon color={method.color} radius="md" size={48} variant="light">
                  <method.icon size={24} />
                </ThemeIcon>
                <AnchorLink
                  c="var(--mantine-color-text)"
                  fw={600}
                  href={method.href}
                  size="lg"
                  target={method.target}
                >
                  {method.text}
                </AnchorLink>
              </Group>
            ))}
          </Stack>
        </Paper>
      </Stack>
    </PageContainer>
  );
}
