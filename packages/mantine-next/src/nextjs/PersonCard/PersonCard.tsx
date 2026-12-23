"use client";

import type { ContactPreview } from "@bondery/schemas";
import { Avatar, Group, Paper, Stack, Text } from "@mantine/core";
import { IconBriefcase, IconCompass } from "@tabler/icons-react";
import type { ReactElement } from "react";
import { getAvatarColorFromName } from "#utils/avatarColor.js";
import { nonEmpty } from "#utils/nonEmpty.js";

type PersonCardIdentity = ContactPreview & {
  middleName?: string | null;
  headline?: string | null;
  location?: string | null;
};

/** Matches the theme tooltip `maw`. Truncate needs a hard cap, not only `minWidth`. */
const PERSON_CARD_WIDTH_PX = 300;

export interface PersonCardProps {
  person: PersonCardIdentity;
  size?: "xs" | "sm" | "md" | "lg" | "xl" | number;
}

/**
 * Renders a compact person card for hover previews.
 * Shows avatar on the left with name and optional headline on the right.
 */
export function PersonCard({ person, size = "md" }: PersonCardProps): ReactElement {
  const fullName = [person.firstName, person.middleName, person.lastName].filter(Boolean).join(" ");

  return (
    <Paper
      bg="white"
      c="gray.7"
      maw={PERSON_CARD_WIDTH_PX}
      miw={PERSON_CARD_WIDTH_PX}
      p="sm"
      radius="md"
      shadow="md"
      style={{ borderColor: "var(--mantine-color-gray-3)" }}
      withBorder
    >
      <Group align="center" gap="sm" w="100%" wrap="nowrap">
        <Avatar
          color={getAvatarColorFromName(person.firstName, person.lastName)}
          name={fullName}
          radius="xl"
          size={size}
          src={nonEmpty(person.avatar)}
        />
        <Stack flex={1} gap={2} miw={0}>
          <Text c="dark.8" fw={700} size="sm" truncate>
            {fullName}
          </Text>
          {person.headline ? (
            <Group gap={4} miw={0} w="100%" wrap="nowrap">
              <IconBriefcase size={12} stroke={1.5} style={{ flexShrink: 0 }} />
              <Text c="gray.7" flex={1} miw={0} size="xs" truncate>
                {person.headline}
              </Text>
            </Group>
          ) : null}
          {person.location ? (
            <Group gap={4} miw={0} w="100%" wrap="nowrap">
              <IconCompass size={12} stroke={1.5} style={{ flexShrink: 0 }} />
              <Text c="gray.7" flex={1} miw={0} size="xs" truncate>
                {person.location}
              </Text>
            </Group>
          ) : null}
        </Stack>
      </Group>
    </Paper>
  );
}
