"use client";

import { getUserFacingError } from "@bondery/helpers/api";
import { detachPromise } from "@bondery/helpers/async";
import { errorNotificationTemplate } from "@bondery/mantine-next";
import { Checkbox } from "@bondery/mantine-next/Checkbox";
import { useIsPhone } from "@bondery/mantine-next/utils/useIsPhone";
import type { TagWithCount } from "@bondery/schemas";
import { ActionIcon, Text, TextInput, UnstyledButton } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconPencil, IconPlus, IconSearch } from "@tabler/icons-react";
import { cn } from "cn";
import { type KeyboardEvent, type ReactNode, useState } from "react";
import {
  useCommonTranslations,
  useGroupsPageTranslations,
  useTagsInputTranslations,
  useTagsSettingsTranslations,
} from "@/lib/i18n/generated/hooks";
import { useContactTagsQuery } from "@/lib/query/hooks/useContacts";
import { useTagsListQuery, useToggleContactTagMutation } from "@/lib/query/hooks/useTags";
import { PERSON_ALL_TAGS } from "@/lib/query/personPageQueryParams";
import { openTagEditorModal } from "./openTagEditorModal";
import classes from "./TagPicker.module.css";
import { TagPill } from "./TagPill";

const OPTION_SELECTOR = "[data-tag-option]";

/** Arrow keys walk through the search field and the rows. */
function moveFocus(event: KeyboardEvent<HTMLElement>) {
  if (event.key !== "ArrowDown" && event.key !== "ArrowUp") {
    return;
  }
  const picker = event.currentTarget.closest("[data-tag-picker]");
  const options = Array.from(picker?.querySelectorAll<HTMLElement>(OPTION_SELECTOR) ?? []);
  const current = options.findIndex((option) => option.matches(":focus"));
  const next = options[current + (event.key === "ArrowDown" ? 1 : -1)];
  if (next) {
    event.preventDefault();
    next.focus();
  }
}

interface TagPickerProps {
  /** Places the search field and the rows, for example with a footer below them. */
  children: (parts: { rows: ReactNode; search: ReactNode }) => ReactNode;
  /** Runs before the tag editor opens. */
  onOpenEditor?: () => void;
  personId: string;
}

/** Adds and removes the tags of one person. Each tap saves. */
export function TagPicker({ children, onOpenEditor, personId }: TagPickerProps) {
  const t = useTagsInputTranslations();
  const tSettings = useTagsSettingsTranslations();
  const tCommon = useCommonTranslations();
  const tGroups = useGroupsPageTranslations();
  const { data: personTags = [] } = useContactTagsQuery(personId);
  const { data: allTags = [] } = useTagsListQuery(PERSON_ALL_TAGS);
  const toggleTagMutation = useToggleContactTagMutation(personId);
  const isPhone = useIsPhone() ?? false;
  const [search, setSearch] = useState("");

  const selectedIds = new Set(personTags.map(({ id }) => id));
  // The tags that the person had at the start stay on top, so a row does not move on a tap.
  const [firstIds] = useState(selectedIds);
  const ordered = [
    ...allTags.filter(({ id }) => firstIds.has(id)),
    ...allTags.filter(({ id }) => !firstIds.has(id)),
  ];
  const query = search.trim();
  const normalizedQuery = query.toLowerCase();
  const matches = ordered.filter(({ label }) => label.toLowerCase().includes(normalizedQuery));
  const hasExactMatch = allTags.some(({ label }) => label.toLowerCase() === normalizedQuery);

  const toggle = (tag: TagWithCount) => {
    const isOn = !selectedIds.has(tag.id);
    detachPromise(toggleTagMutation.mutateAsync({ isOn, tag }), (error) => {
      notifications.show(
        errorNotificationTemplate({
          description: getUserFacingError(error, tCommon),
          title: t(isOn ? "AddErrorTitle" : "RemoveErrorTitle", { name: tag.label }),
        }),
      );
    });
  };

  const create = () => {
    onOpenEditor?.();
    openTagEditorModal({
      initialLabel: query,
      initialPersonIds: [personId],
      usedColors: allTags.map(({ color }) => color),
    });
  };

  const handleSearchKey = (event: KeyboardEvent<HTMLInputElement>) => {
    moveFocus(event);
    if (event.key !== "Enter" || event.nativeEvent.isComposing || !query) {
      return;
    }
    event.preventDefault();
    const [first] = matches;
    if (first) {
      toggle(first);
      return;
    }
    create();
  };

  const searchField = (
    <TextInput
      aria-label={t("SearchPlaceholder")}
      // On a phone the keyboard would cover the list before you can read it.
      data-autofocus={isPhone ? undefined : true}
      data-tag-option
      leftSection={<IconSearch size={16} />}
      onChange={(event) => setSearch(event.currentTarget.value)}
      onKeyDown={handleSearchKey}
      placeholder={t("SearchPlaceholder")}
      value={search}
    />
  );

  const rows = (
    <div className={classes["rows"]}>
      {matches.map((tag, index) => (
        <div
          className={classes["row"]}
          data-active={query && index === 0 ? true : undefined}
          key={tag.id}
        >
          <Checkbox
            checked={selectedIds.has(tag.id)}
            classNames={{
              body: classes["body"] ?? "",
              label: classes["label"] ?? "",
              labelWrapper: classes["labelWrapper"] ?? "",
              root: classes["option"] ?? "",
            }}
            data-tag-option
            label={
              <>
                <span className={classes["pill"]}>
                  <TagPill color={tag.color} label={tag.label} size="sm" />
                </span>
                <Text c="dimmed" className={classes["count"] ?? ""} component="span" size="sm">
                  {tag.contactCount > 0
                    ? tGroups("ContactCount", { count: tag.contactCount })
                    : tSettings("NoPeopleYet")}
                </Text>
              </>
            }
            onChange={() => toggle(tag)}
            onKeyDown={(event) => {
              moveFocus(event);
              if (event.key === "Enter") {
                event.preventDefault();
                toggle(tag);
              }
            }}
          />
          <ActionIcon
            aria-label={t("EditTagLabel", { name: tag.label })}
            color="gray"
            onClick={() => {
              onOpenEditor?.();
              openTagEditorModal({ tag });
            }}
            size="2.75rem"
            variant="subtle"
          >
            <IconPencil size={18} />
          </ActionIcon>
        </div>
      ))}
      {hasExactMatch ? null : (
        <UnstyledButton
          className={cn(classes["row"], classes["create"])}
          data-active={query && matches.length === 0 ? true : undefined}
          data-tag-option
          onClick={create}
          onKeyDown={moveFocus}
        >
          <IconPlus size={20} />
          <Text component="span" fw={500}>
            {query ? t("CreateNewTagOption", { label: query }) : t("CreateNewTagEmpty")}
          </Text>
        </UnstyledButton>
      )}
    </div>
  );

  return <div data-tag-picker>{children({ rows, search: searchField })}</div>;
}
