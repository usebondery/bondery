import { Group, Stack, Text } from "@mantine/core";
import type { ReactElement, ReactNode } from "react";
import { PhotoAvatar } from "#PhotoAvatar/index.js";

export interface UserCardProps {
  avatarUrl?: string | null;
  name: string;
  rightSection?: ReactNode;
  subtitle?: string;
}

/**
 * Compact user identity card with avatar and primary/secondary text.
 */
export function UserCard({ name, subtitle, avatarUrl, rightSection }: UserCardProps): ReactElement {
  return (
    <Group align="center" justify="space-between" wrap="nowrap">
      <Group align="center" gap="md" wrap="nowrap">
        <PhotoAvatar name={name} radius="xl" size="md" src={avatarUrl ?? undefined} />
        <Stack gap={0}>
          <Text fw={500} size="sm" truncate>
            {name}
          </Text>
          {subtitle ? (
            <Text size="xs" style={{ color: "inherit" }} truncate>
              {subtitle}
            </Text>
          ) : null}
        </Stack>
      </Group>
      {rightSection}
    </Group>
  );
}
