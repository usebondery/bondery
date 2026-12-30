import { getAvatarColorFromName } from "@bondery/mantine-next/utils/avatarColor";
import { Group, Paper, Stack, Text } from "@mantine/core";
import { UserAvatar } from "@/components/shell/UserAvatar";

type AccountCardProps = {
  avatarUrl: string | null;
  email: string;
  /** Without a name, the email takes its place. */
  name: string | null;
};

/** Shows which account a step is about: photo, name and email. */
export function AccountCard({ avatarUrl, email, name }: AccountCardProps) {
  const title = name?.trim() || email;

  return (
    <Paper data-testid="account-card" p="sm" radius="md" withBorder>
      <Group gap="sm" wrap="nowrap">
        <UserAvatar
          avatarUrl={avatarUrl}
          color={getAvatarColorFromName(title)}
          size={44}
          userName={title}
        />
        {/* The whole address matters here, so a long one wraps and is not cut. */}
        <Stack gap={0} miw={0} style={{ overflowWrap: "anywhere" }}>
          <Text fw={600}>{title}</Text>
          {title === email ? null : (
            <Text c="dimmed" size="sm">
              {email}
            </Text>
          )}
        </Stack>
      </Group>
    </Paper>
  );
}
