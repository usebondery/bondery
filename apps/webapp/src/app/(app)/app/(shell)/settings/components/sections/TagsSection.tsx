"use client";

import { Group } from "@mantine/core";
import { AddNewTagButton } from "@/components/tags/AddNewTagButton";
import { openTagEditorModal } from "@/components/tags/openTagEditorModal";
import { TagPill } from "@/components/tags/TagPill";
import { useTagsSettingsTranslations } from "@/lib/i18n/generated/hooks";
import { useTagsListQuery } from "@/lib/query/hooks/useTags";
import { SETTINGS_TAGS_PREVIEW } from "@/lib/query/settingsPageQueryParams";
import { SettingsBlock, SettingsGroup } from "../layout/SettingsGroup";

function ignoreTagEditorCallback() {
  // no-op: settings tags refresh from the tags list query, not modal callbacks
}

export function TagsSection() {
  const t = useTagsSettingsTranslations();
  const { data: tags = [] } = useTagsListQuery(SETTINGS_TAGS_PREVIEW);

  return (
    <SettingsGroup>
      <SettingsBlock>
        <Group align="center" gap="sm">
          {tags.map((tag) => (
            <TagPill
              color={tag.color}
              key={tag.id}
              label={tag.label}
              onClick={() => {
                openTagEditorModal({
                  mode: "edit",
                  onCreated: ignoreTagEditorCallback,
                  onDeleted: ignoreTagEditorCallback,
                  onUpdated: ignoreTagEditorCallback,
                  tag,
                });
              }}
              showEditIcon={true}
              tooltipLabel={t("ClickToEdit")}
            />
          ))}

          <AddNewTagButton
            label={t("AddNewTag")}
            onClick={() => {
              openTagEditorModal({
                mode: "create",
                onCreated: ignoreTagEditorCallback,
                onDeleted: ignoreTagEditorCallback,
                onUpdated: ignoreTagEditorCallback,
              });
            }}
          />
        </Group>
      </SettingsBlock>
    </SettingsGroup>
  );
}
