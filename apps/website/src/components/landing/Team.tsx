import { ActionIconLink, hrefAssert } from "@bondery/mantine-next";
import { Avatar, Card, Flex, Group, Stack, Text, Title } from "@mantine/core";
import { IconBrandLinkedin, IconBrandX } from "@tabler/icons-react";
import { PageContainer } from "@/components/page-container";
import { buildTeamMembers, type TeamMember } from "@/data/team";
import { getWebsiteLandingTranslations } from "@/lib/i18n/generated/hooks.server";
import { LANDING_SECTION_IDS } from "./sectionIds";

interface TeamProps {
  title?: string;
}

function TeamCard({ member }: { member: TeamMember }) {
  return (
    <Card className="card-scale-effect" padding="lg" withBorder>
      <Group align="center" gap="lg">
        <Avatar alt={member.name} size={160} src={member.image} />
        <Stack align="left" gap="sm">
          <Stack gap={0}>
            <Text c="var(--mantine-default-text-color)" fw="bold" size="xl">
              {member.name}
            </Text>
            <Text c="dimmed" fw={500} size="md">
              {member.role}
            </Text>
          </Stack>
          <Text c="dimmed" miw={200} size="sm">
            {member.description}
          </Text>

          <Group gap="xs">
            <ActionIconLink
              ariaLabel={`${member.name} on LinkedIn`}
              color="gray"
              href={hrefAssert(member.linkedin)}
              icon={<IconBrandLinkedin />}
              rel="noopener noreferrer"
              size="lg"
              target="_blank"
              variant="subtle"
            />
            {member.x ? (
              <ActionIconLink
                ariaLabel={`${member.name} on X`}
                color="gray"
                href={hrefAssert(member.x)}
                icon={<IconBrandX />}
                rel="noopener noreferrer"
                size="lg"
                target="_blank"
                variant="subtle"
              />
            ) : null}
          </Group>
        </Stack>
      </Group>
    </Card>
  );
}

export async function Team({ title }: TeamProps) {
  const tTeam = await getWebsiteLandingTranslations("Team");
  const tMembers = await getWebsiteLandingTranslations("Team.Members");
  const members = buildTeamMembers(tMembers);

  return (
    <PageContainer id={LANDING_SECTION_IDS.team} mb="xl" py="xl" size="lg">
      <Title fw={700} fz="1.875rem" mb="3rem" order={2} ta="center">
        {title ?? tTeam("Title")}
      </Title>
      <Flex gap="xl" justify="center" wrap="wrap">
        {members.map((member) => (
          <TeamCard key={member.name} member={member} />
        ))}
      </Flex>
    </PageContainer>
  );
}
