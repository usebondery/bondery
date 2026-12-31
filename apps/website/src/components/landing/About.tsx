import about from "@bondery/translations/locales/en/features/pages/AboutPage.json" with {
  type: "json",
};
import { Box, Grid, GridCol, Image, Stack, Text, Title } from "@mantine/core";
import { Team } from "@/components/landing/Team";
import { PageContainer } from "@/components/page-container";
import { getWebsiteLandingTranslations } from "@/lib/i18n/generated/hooks.server";

export async function About() {
  const t = await getWebsiteLandingTranslations("About");

  return (
    <>
      <PageContainer mt="xl" py="xl" size="lg">
        <Stack gap="xl">
          <Box>
            <Stack gap="md">
              <Title order={1} ta="center">
                {about.PeopleTitle}
              </Title>
              <Text c="dimmed" maw={760} mx="auto" size="lg" ta="center">
                {about.PeopleSubtitle}
              </Text>
            </Stack>
          </Box>

          <Box>
            <Grid align="center" gap="xl">
              <GridCol span={{ base: 12, md: 6 }}>
                <Image
                  alt={about.FoundersPhotoAlt}
                  fit="cover"
                  h={360}
                  radius="md"
                  src="/images/team/sveetya.png"
                />
              </GridCol>
              <GridCol span={{ base: 12, md: 6 }}>
                <Stack gap="sm">
                  <Title order={2}>{t("StoryTitle")}</Title>
                  <Text c="dimmed">{about.Story}</Text>
                </Stack>
              </GridCol>
            </Grid>
          </Box>
        </Stack>
      </PageContainer>

      <Team title={about.WorkingOnBonderyTitle} />
    </>
  );
}
