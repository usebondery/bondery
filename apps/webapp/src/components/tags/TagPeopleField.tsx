"use client";

import { formatContactName } from "@bondery/helpers/contact";
import { PersonAvatarGroup } from "@bondery/mantine-next";
import type { ContactPreview } from "@bondery/schemas";
import { Button, Group, Stack, Text, VisuallyHidden } from "@mantine/core";
import { useGroupsPageTranslations, useTagsSettingsTranslations } from "@/lib/i18n/generated/hooks";

interface TagPeopleFieldProps {
  count: number;
  disabled: boolean;
  onEdit: () => void;
  people: ContactPreview[];
}

/** The people who have the tag: the first faces and the count, as on a group card. */
export function TagPeopleField({ count, disabled, onEdit, people }: TagPeopleFieldProps) {
  const t = useTagsSettingsTranslations();
  const tGroups = useGroupsPageTranslations();
  const label = t("PeopleWithTagLabel");
  const action = count > 0 ? tGroups("Edit") : tGroups("AddGroupModal.AddPeople");
  return (
    <Stack gap={4}>
      <Text fw={500} size="sm">
        {label}
      </Text>
      <Group gap="sm" justify="space-between" wrap="nowrap">
        <Group gap="sm" wrap="nowrap">
          {count > 0 && people.length > 0 ? (
            <>
              {/* The avatars have no text alternative, so a screen reader gets the names. */}
              <VisuallyHidden>{people.map(formatContactName).join(", ")}</VisuallyHidden>
              <div aria-hidden>
                <PersonAvatarGroup people={people} size="sm" totalCount={count} />
              </div>
            </>
          ) : null}
          <Text c="dimmed" size="sm">
            {count > 0 ? tGroups("ContactCount", { count }) : t("NoPeopleYet")}
          </Text>
        </Group>
        <Button
          aria-label={`${action}: ${label}`}
          disabled={disabled}
          flex="none"
          mih={{ base: "2.75rem", sm: 0 }}
          // Without a border, the text lines up with the edge of the form.
          mr="-1.125rem"
          onClick={onEdit}
          size="sm"
          variant="subtle"
        >
          {action}
        </Button>
      </Group>
    </Stack>
  );
}
