"use client";

import { useIsPhone } from "@bondery/mantine-next/utils/useIsPhone";
import { Button, Group, Popover, ScrollArea, Stack, Text, Title } from "@mantine/core";
import { IconPencil, IconPlus } from "@tabler/icons-react";
import { useState } from "react";
import { openPersonTagsModal } from "@/components/tags/openPersonTagsModal";
import { TagPicker } from "@/components/tags/TagPicker";
import { TagPill } from "@/components/tags/TagPill";
import {
  useEmptyPageTranslations,
  useTagsInputTranslations,
  useTagsSettingsTranslations,
} from "@/lib/i18n/generated/hooks";
import { routePeopleWithTag } from "@/lib/navigation/route/people";
import { useContactTagsQuery } from "@/lib/query/hooks/useContacts";

const MAX_LIST_HEIGHT = 320;

/** The tags of a person. A tag opens the people who have it, and the button opens the list of tags. */
export function PersonTagsSection({ personId }: { personId: string }) {
  const t = useTagsInputTranslations();
  const tSettings = useTagsSettingsTranslations();
  const tEmpty = useEmptyPageTranslations();
  const isPhone = useIsPhone() ?? false;
  const [isOpen, setIsOpen] = useState(false);
  const { data: tags } = useContactTagsQuery(personId);
  const hasTags = tags !== undefined && tags.length > 0;

  return (
    <section>
      <Group justify="space-between" mb="xs" wrap="nowrap">
        <Title fw={600} order={2} size="sm">
          {t("Label")}
        </Title>
        <Popover
          onChange={setIsOpen}
          opened={isOpen && !isPhone}
          position="bottom-end"
          shadow="md"
          trapFocus
          width={400}
        >
          <Popover.Target>
            <Button
              leftSection={hasTags ? <IconPencil size={16} /> : <IconPlus size={16} />}
              mih={{ base: "2.75rem", sm: 0 }}
              // Without a border, the text lines up with the edge of the card.
              mr={{ base: "-1.125rem", sm: 0 }}
              onClick={() => {
                if (isPhone) {
                  openPersonTagsModal(personId);
                  return;
                }
                setIsOpen((current) => !current);
              }}
              size="sm"
              variant={isPhone ? "subtle" : "outline"}
            >
              {hasTags ? t("EditTitle") : t("AddTagsButton")}
            </Button>
          </Popover.Target>
          <Popover.Dropdown p="xs">
            <TagPicker onOpenEditor={() => setIsOpen(false)} personId={personId}>
              {({ rows, search }) => (
                <Stack gap="xs">
                  {search}
                  <ScrollArea.Autosize mah={MAX_LIST_HEIGHT} type="auto">
                    {rows}
                  </ScrollArea.Autosize>
                </Stack>
              )}
            </TagPicker>
          </Popover.Dropdown>
        </Popover>
      </Group>
      {hasTags ? (
        <Group gap="xs">
          {tags.map(({ color, id, label }) => (
            <TagPill
              color={color}
              href={routePeopleWithTag(id)}
              key={id}
              label={label}
              size={isPhone ? "md" : "sm"}
              tooltipLabel={tSettings("PeopleWithTagLabel")}
            />
          ))}
        </Group>
      ) : null}
      {tags?.length === 0 ? (
        <Text c="dimmed" size="sm">
          {tEmpty("TagsTitle")}
        </Text>
      ) : null}
    </section>
  );
}
