// biome-ignore-all lint/nursery/useReactCompiler: intentional ref sync and controlled local state for React Compiler
"use client";

import { getUserFacingError, isApiError } from "@bondery/helpers/api";
import {
  errorNotificationTemplate,
  loadingNotificationTemplate,
  ModalFooter,
  ModalTitle,
  PeopleMultiPickerInput,
} from "@bondery/mantine-next";
import {
  type ContactPreview,
  type ContactSelectable,
  createTagSchema,
  type TagWithCount,
} from "@bondery/schemas";
import {
  Center,
  ColorInput,
  DEFAULT_THEME,
  Group,
  Loader,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import { schemaResolver, useForm } from "@mantine/form";
import { modals } from "@mantine/modals";
import { notifications } from "@mantine/notifications";
import { IconTag, IconTagPlus, IconTrash } from "@tabler/icons-react";
import { useEffect, useRef, useState } from "react";
import { openStandardConfirmModal } from "@/components/modals/openStandardConfirmModal";
import { captureEvent } from "@/lib/analytics/client";
import { searchContactsPage } from "@/lib/contacts/searchContacts";
import { useCommonTranslations, useTagsSettingsTranslations } from "@/lib/i18n/generated/hooks";
import { createModalId, useModalDismiss } from "@/lib/modals";
import { DEBOUNCE_MS } from "@/lib/platform/config";
import { useContactsSelectableListQuery } from "@/lib/query/hooks/useContacts";
import {
  useCreateTagMutation,
  useDeleteTagMutation,
  useSyncTagContactsByIdMutation,
  useTagMembersQuery,
  useUpdateTagByIdMutation,
} from "@/lib/query/hooks/useTags";
import { SELECTABLE_CONTACTS } from "@/lib/query/sharedListParams";
import {
  diffTagPeople,
  rebaseTagPeople,
  saveTagThenPeople,
  type TagPeopleSelection,
} from "./tagPeople";

const COLOR_SWATCHES = [
  ...DEFAULT_THEME.colors.red.slice(5, 8),
  ...DEFAULT_THEME.colors.pink.slice(5, 8),
  ...DEFAULT_THEME.colors.grape.slice(5, 8),
  ...DEFAULT_THEME.colors.violet.slice(5, 8),
  ...DEFAULT_THEME.colors.indigo.slice(5, 8),
  ...DEFAULT_THEME.colors.blue.slice(5, 8),
  ...DEFAULT_THEME.colors.cyan.slice(5, 8),
  ...DEFAULT_THEME.colors.teal.slice(5, 8),
  ...DEFAULT_THEME.colors.green.slice(5, 8),
  ...DEFAULT_THEME.colors.lime.slice(5, 8),
  ...DEFAULT_THEME.colors.yellow.slice(5, 8),
  ...DEFAULT_THEME.colors.orange.slice(5, 8),
];

function randomHexColor() {
  return `#${Math.floor(Math.random() * 0xff_ff_ff)
    .toString(16)
    .padStart(6, "0")}`;
}

interface OpenTagEditorModalOptions {
  initialLabel?: string;
  initialSelectedPersonIds?: string[];
  mode: "create" | "edit";
  onCreated: (tag: TagWithCount, selectedPersonIds: string[]) => void;
  onDeleted: (tagId: string) => void;
  onUpdated: (tag: TagWithCount, selectedPersonIds: string[]) => void;
  tag?: TagWithCount;
}

const NO_SELECTED_PERSON_IDS: string[] = [];

interface TagEditorModalBodyProps extends OpenTagEditorModalOptions {
  modalId: string;
}

function TagEditorModalBody({
  modalId,
  mode,
  tag,
  initialLabel,
  initialSelectedPersonIds = NO_SELECTED_PERSON_IDS,
  onCreated,
  onUpdated,
  onDeleted,
}: TagEditorModalBodyProps) {
  const t = useTagsSettingsTranslations();
  const tCommon = useCommonTranslations();
  const createTagMutation = useCreateTagMutation();
  const updateTagByIdMutation = useUpdateTagByIdMutation();
  const syncTagContactsMutation = useSyncTagContactsByIdMutation();
  const deleteTagMutation = useDeleteTagMutation();

  const { data: contactsData, isLoading: isLoadingContactsList } =
    useContactsSelectableListQuery(SELECTABLE_CONTACTS);
  const { data: tagMembers, isLoading: isLoadingMembers } = useTagMembersQuery(
    tag?.id ?? "",
    undefined,
    mode === "edit" && Boolean(tag),
  );

  const form = useForm<{ label: string; color: string }>({
    initialValues: {
      color: tag?.color ?? randomHexColor(),
      label: initialLabel ?? tag?.label ?? "",
    },
    mode: "controlled",
    validate: schemaResolver(createTagSchema, { sync: true }),
  });

  const allContacts = contactsData?.contacts ?? [];
  const pickerContacts = (() => {
    const merged = new Map(allContacts.map((contact) => [contact.id, contact]));
    for (const member of tagMembers?.contacts ?? []) {
      if (!merged.has(member.id)) {
        merged.set(member.id, {
          avatar: member.avatar,
          firstName: member.firstName,
          headline: null,
          id: member.id,
          lastName: member.lastName,
          location: null,
          middleName: null,
          myself: false,
        });
      }
    }
    return Array.from(merged.values());
  })();
  const [people, setPeople] = useState<TagPeopleSelection>({
    saved: [],
    selected: mode === "create" ? initialSelectedPersonIds : [],
  });
  const selectedIds = people.selected;
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitLockRef = useRef<boolean>(false);
  const setSubmitLock = (locked: boolean) => {
    submitLockRef.current = locked;
  };

  useEffect(() => {
    if (mode !== "edit" || !tagMembers) {
      return;
    }
    const ids = tagMembers.contacts.map((person) => person.id);
    setPeople((current) => rebaseTagPeople(current, ids));
  }, [mode, tagMembers]);

  const isLoadingContacts =
    isLoadingContactsList || (mode === "edit" && Boolean(tag) && isLoadingMembers);

  const isBlocking = isSubmitting || isLoadingContacts;
  const { closeModal, closeModalSync } = useModalDismiss(modalId, isBlocking);

  const buildPreviewContacts = (ids: string[]): ContactPreview[] => {
    const map = new Map(pickerContacts.map((contact) => [contact.id, contact]));
    return ids
      .map((id) => map.get(id))
      .filter((contact): contact is ContactSelectable => contact !== null && contact !== undefined)
      .slice(0, 3)
      .map((contact) => ({
        avatar: contact.avatar,
        firstName: contact.firstName,
        id: contact.id,
        lastName: contact.lastName,
      }));
  };

  const syncMembers = async (tagId: string) => {
    const { toAdd, toRemove } = diffTagPeople(people);

    if (toAdd.length === 0 && toRemove.length === 0) {
      return;
    }

    await syncTagContactsMutation.mutateAsync({ tagId, toAdd, toRemove });
  };

  const handleSave = async (values: typeof form.values) => {
    if (submitLockRef.current || isSubmitting) {
      return;
    }

    const trimmedLabel = values.label.trim();
    const color = values.color.trim();
    if (!trimmedLabel || !color) {
      return;
    }

    setSubmitLock(true);
    setIsSubmitting(true);

    const loadingId = notifications.show(
      loadingNotificationTemplate({
        description: t("SavingDescription"),
        title: t("SavingTitle"),
      }),
    );

    try {
      if (mode === "create") {
        const { arePeopleSaved, tag: created } = await saveTagThenPeople({
          savePeople: (newTag) => syncMembers(newTag.id),
          saveTag: async () => {
            const newTag = await createTagMutation.mutateAsync({ color, label: trimmedLabel });

            notifications.hide(loadingId);
            captureEvent("tags:tag_create");

            closeModalSync();
            return newTag;
          },
        });

        if (!arePeopleSaved) {
          notifications.show(
            errorNotificationTemplate({
              description: t("AddPeopleErrorDescription"),
              title: t("AddPeopleErrorTitle", { name: trimmedLabel }),
            }),
          );
        }
        const addedIds = arePeopleSaved ? selectedIds : [];

        try {
          onCreated(
            {
              ...created,
              color,
              contactCount: addedIds.length,
              label: trimmedLabel,
              previewContacts: buildPreviewContacts(addedIds),
            },
            addedIds,
          );
        } catch {
          // Keep persistence successful even if caller-side UI update throws.
        }
      } else if (tag) {
        const { arePeopleSaved } = await saveTagThenPeople({
          savePeople: () => syncMembers(tag.id),
          saveTag: () =>
            updateTagByIdMutation.mutateAsync({
              patch: { color, label: trimmedLabel },
              tagId: tag.id,
            }),
        });

        notifications.hide(loadingId);

        if (!arePeopleSaved) {
          // The modal stays open with the picked people, so Save tries again.
          notifications.show(
            errorNotificationTemplate({
              description: t("UpdatePeopleErrorDescription"),
              title: t("UpdatePeopleErrorTitle", { name: trimmedLabel }),
            }),
          );
          return;
        }

        captureEvent("tags:tag_update");
        closeModalSync();

        try {
          onUpdated(
            {
              ...tag,
              color,
              contactCount: selectedIds.length,
              label: trimmedLabel,
              previewContacts: buildPreviewContacts(selectedIds),
            },
            selectedIds,
          );
        } catch {
          // Keep persistence successful even if caller-side UI update throws.
        }
      }
    } catch (error) {
      notifications.hide(loadingId);

      // A duplicate label is a field problem, so show it under the input.
      if (isApiError(error) && error.status === 409 && error.code === "tag_label_exists") {
        form.setFieldError("label", t("TagExists"));
        return;
      }

      notifications.show(
        errorNotificationTemplate({
          description: t("SaveErrorDescription"),
          title: t("SaveErrorTitle"),
        }),
      );
    } finally {
      setIsSubmitting(false);
      setSubmitLock(false);
    }
  };

  const requestDelete = () => {
    if (!tag) {
      return;
    }

    openStandardConfirmModal({
      cancelLabel: t("CancelButton"),
      confirmColor: "red",
      confirmLabel: t("DeleteConfirmButton"),
      message: <Text size="sm">{t("DeleteConfirmMessage", { label: tag.label })}</Text>,
      onConfirm: async () => {
        try {
          await deleteTagMutation.mutateAsync(tag.id);

          captureEvent("tags:tag_delete");

          closeModalSync();
          onDeleted(tag.id);
        } catch (error) {
          notifications.show(
            errorNotificationTemplate({
              description: getUserFacingError(error, tCommon),
              title: t("DeleteErrorTitle"),
            }),
          );
        }
      },
      title: (
        <ModalTitle
          icon={<IconTrash size={20} stroke={1.5} />}
          isDangerous
          text={t("DeleteConfirmTitle")}
        />
      ),
    });
  };
  return (
    <form onSubmit={form.onSubmit(handleSave)}>
      <Stack gap="md">
        <Group align="flex-start" gap="md" grow>
          <ColorInput
            disabled={isBlocking}
            format="hex"
            label={t("ColorLabel")}
            placeholder="#A1B2C3"
            required
            swatches={COLOR_SWATCHES}
            swatchesPerRow={9}
            withAsterisk
            {...form.getInputProps("color")}
          />

          <TextInput
            data-autofocus
            disabled={isBlocking}
            label={t("LabelLabel")}
            placeholder={t("LabelPlaceholder")}
            required
            withAsterisk
            {...form.getInputProps("label")}
          />
        </Group>

        <Stack gap="xs">
          <Text fw={500} size="sm">
            {t("PeopleWithTagLabel")}
          </Text>
          {isLoadingContacts ? (
            <Center py="xs">
              <Loader size="sm" />
            </Center>
          ) : (
            <PeopleMultiPickerInput
              contacts={pickerContacts}
              contactsHasMore={contactsData?.pagination.hasMore ?? false}
              disabled={isBlocking}
              loadingMoreLabel={t("LoadingMoreLabel")}
              loadMoreErrorLabel={t("LoadMoreError")}
              loadMoreRetryLabel={t("LoadMoreRetry")}
              noResultsLabel={t("NoPeopleFound")}
              onChange={(selected) => setPeople((current) => ({ ...current, selected }))}
              onSearch={searchContactsPage}
              placeholder={t("AddFirstPersonPlaceholder")}
              searchDebounceMs={DEBOUNCE_MS.search}
              searchingLabel={t("SearchingLabel")}
              selectedIds={selectedIds}
            />
          )}
        </Stack>

        <ModalFooter
          actionDisabled={isSubmitting || !form.values.label.trim() || !form.values.color.trim()}
          actionLabel={mode === "create" ? t("CreateButton") : t("SaveButton")}
          actionLeftSection={mode === "create" ? <IconTagPlus size={16} /> : undefined}
          actionLoading={isSubmitting}
          actionType="submit"
          cancelDisabled={isSubmitting}
          cancelLabel={t("CancelButton")}
          dangerDisabled={isSubmitting}
          dangerLabel={mode === "edit" ? t("DeleteButton") : undefined}
          onCancel={closeModal}
          onDanger={mode === "edit" ? requestDelete : undefined}
        />
      </Stack>
    </form>
  );
}

function TagEditorModalTitle({ mode }: { mode: "create" | "edit" }) {
  const t = useTagsSettingsTranslations();
  return (
    <ModalTitle
      icon={
        mode === "create" ? (
          <IconTagPlus size={20} stroke={1.5} />
        ) : (
          <IconTag size={20} stroke={1.5} />
        )
      }
      text={mode === "edit" ? t("EditTitle") : t("CreateTitle")}
    />
  );
}

export function openTagEditorModal(options: OpenTagEditorModalOptions) {
  const modalId = createModalId("tag-editor");

  modals.open({
    centered: true,
    children: <TagEditorModalBody modalId={modalId} {...options} />,
    modalId,
    size: "md",
    title: <TagEditorModalTitle mode={options.mode} />,
  });
}
