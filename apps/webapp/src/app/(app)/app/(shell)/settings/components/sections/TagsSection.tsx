"use client";

import { getUserFacingError } from "@bondery/helpers/api";
import { detachPromise } from "@bondery/helpers/async";
import type { TagWithCount } from "@bondery/schemas";
import { Button, Stack, Text } from "@mantine/core";
import { IconPlus, IconRefresh } from "@tabler/icons-react";
import { EmptyState } from "@/components/shell/message/EmptyState";
import { openDeleteTagModal } from "@/components/tags/openDeleteTagModal";
import { openTagEditorModal } from "@/components/tags/openTagEditorModal";
import {
  useCommonTranslations,
  useEmptyPageTranslations,
  useTagsSettingsTranslations,
} from "@/lib/i18n/generated/hooks";
import { useTagsListQuery } from "@/lib/query/hooks/useTags";
import { SETTINGS_TAGS_PREVIEW } from "@/lib/query/settingsPageQueryParams";
import { TagRow, TagRowSkeleton } from "../cards/TagRow";
import { SettingsBlock, SettingsGroup } from "../layout/SettingsGroup";

const SKELETON_ROWS = ["first", "second", "third", "fourth"];

function ignoreTagEditorCallback() {
  // no-op: settings tags refresh from the tags list query, not modal callbacks
}

/** Opens the editor for a tag, or for a new one. */
function openTag(tag?: TagWithCount) {
  openTagEditorModal({
    mode: tag ? "edit" : "create",
    onCreated: ignoreTagEditorCallback,
    onUpdated: ignoreTagEditorCallback,
    ...(tag ? { tag } : {}),
  });
}

/** Every tag as a row with a menu to edit or delete it. */
export function TagsSection() {
  const t = useTagsSettingsTranslations();
  const tCommon = useCommonTranslations();
  const tEmpty = useEmptyPageTranslations();
  const {
    data: tags,
    error,
    isError,
    isFetching,
    refetch,
  } = useTagsListQuery(SETTINGS_TAGS_PREVIEW);

  if (tags?.length === 0) {
    return (
      <EmptyState
        action={{ icon: IconPlus, label: t("AddNewTag"), onClick: () => openTag() }}
        art="tags"
        text={t("Description")}
        title={tEmpty("TagsTitle")}
      />
    );
  }

  const renderRows = () => {
    if (tags) {
      return tags.map((tag) => (
        <TagRow
          key={tag.id}
          onDelete={() => openDeleteTagModal({ label: tag.label, tagId: tag.id })}
          onEdit={() => openTag(tag)}
          tag={tag}
        />
      ));
    }
    if (isError) {
      return (
        <SettingsBlock>
          <Stack align="center" gap="xs" py="sm" ta="center">
            <Text fw={500}>{t("LoadErrorTitle")}</Text>
            <Text c="dimmed" size="sm">
              {getUserFacingError(error, tCommon)}
            </Text>
            <Button
              leftSection={<IconRefresh size={16} />}
              loading={isFetching}
              mt="xs"
              onClick={() => detachPromise(refetch())}
              variant="default"
            >
              {tCommon("actions.retry")}
            </Button>
          </Stack>
        </SettingsBlock>
      );
    }
    return SKELETON_ROWS.map((row) => <TagRowSkeleton key={row} />);
  };

  return (
    <SettingsGroup
      action={
        <Button
          leftSection={<IconPlus size={16} />}
          onClick={() => openTag()}
          size="sm"
          variant="outline"
        >
          {t("AddNewTag")}
        </Button>
      }
      description={t("Description")}
    >
      {renderRows()}
    </SettingsGroup>
  );
}
