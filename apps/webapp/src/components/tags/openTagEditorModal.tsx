// biome-ignore-all lint/nursery/useReactCompiler: intentional ref sync and controlled local state for React Compiler
"use client";

import { isApiError } from "@bondery/helpers/api";
import {
  errorNotificationTemplate,
  loadingNotificationTemplate,
  ModalFooter,
  ModalTitle,
  PeopleMultiPickerInput,
} from "@bondery/mantine-next";
import { useIsPhone } from "@bondery/mantine-next/utils/useIsPhone";
import { createTagSchema, type TagWithCount } from "@bondery/schemas";
import { Center, Loader, Stack, TextInput } from "@mantine/core";
import { schemaResolver, useForm } from "@mantine/form";
import { modals } from "@mantine/modals";
import { notifications } from "@mantine/notifications";
import { IconPalette, IconTag, IconTagPlus, IconUsers } from "@tabler/icons-react";
import { useEffect, useRef, useState } from "react";
import { captureEvent } from "@/lib/analytics/client";
import { searchContactsPage } from "@/lib/contacts/searchContacts";
import { useCommonTranslations, useTagsSettingsTranslations } from "@/lib/i18n/generated/hooks";
import { createModalId, useModalDismiss } from "@/lib/modals";
import { DEBOUNCE_MS } from "@/lib/platform/config";
import { useContactsSelectableListQuery } from "@/lib/query/hooks/useContacts";
import {
  useCreateTagMutation,
  useSyncTagContactsByIdMutation,
  useTagMembersQuery,
  useUpdateTagByIdMutation,
} from "@/lib/query/hooks/useTags";
import { SELECTABLE_CONTACTS } from "@/lib/query/sharedListParams";
import { CustomColorStep } from "./CustomColorStep";
import { openDeleteTagModal } from "./openDeleteTagModal";
import { TagColorField } from "./TagColorField";
import { TagPeopleField } from "./TagPeopleField";
import { TagPreview } from "./TagPreview";
import { isPresetColor, pickTagColor } from "./tagColors";
import {
  diffTagPeople,
  rebaseTagPeople,
  saveTagThenPeople,
  type TagPeopleSelection,
} from "./tagPeople";

interface EditTag {
  tag: TagWithCount;
}

interface CreateTag {
  initialLabel?: string;
  /** The new tag goes to these people. */
  initialPersonIds?: string[];
  tag?: undefined;
  /** The colors of the other tags. The new tag starts with one that is not in use. */
  usedColors: Array<string | null>;
}

type TagEditorOptions = CreateTag | EditTag;
type TagEditorStep = "color" | "people" | "tag";

const MAX_FACES = 3;

function getInitialValues(options: TagEditorOptions) {
  return options.tag
    ? { color: options.tag.color ?? pickTagColor([]), label: options.tag.label }
    : { color: pickTagColor(options.usedColors), label: options.initialLabel ?? "" };
}

function TagEditorModalBody({ modalId, ...options }: TagEditorOptions & { modalId: string }) {
  const { tag } = options;
  const t = useTagsSettingsTranslations();
  const tCommon = useCommonTranslations();
  const isPhone = useIsPhone() ?? false;
  const createTagMutation = useCreateTagMutation();
  const updateTagByIdMutation = useUpdateTagByIdMutation();
  const syncTagContactsMutation = useSyncTagContactsByIdMutation();

  const { data: contactsData, isLoading: isLoadingContactsList } =
    useContactsSelectableListQuery(SELECTABLE_CONTACTS);
  const { data: tagMembers, isLoading: isLoadingMembers } = useTagMembersQuery(
    tag?.id ?? "",
    undefined,
    Boolean(tag),
  );

  const form = useForm<{ label: string; color: string }>({
    initialValues: getInitialValues(options),
    mode: "controlled",
    validate: schemaResolver(createTagSchema, { sync: true }),
  });
  const { color, label } = form.values;
  const [step, setStep] = useState<TagEditorStep>("tag");
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [customColor, setCustomColor] = useState(isPresetColor(color) ? null : color);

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
    selected: options.tag ? [] : (options.initialPersonIds ?? []),
  });
  const selectedIds = people.selected;
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitLockRef = useRef<boolean>(false);
  const setSubmitLock = (locked: boolean) => {
    submitLockRef.current = locked;
  };

  useEffect(() => {
    if (!tagMembers) {
      return;
    }
    const ids = tagMembers.contacts.map((person) => person.id);
    setPeople((current) => rebaseTagPeople(current, ids));
  }, [tagMembers]);

  const isLoadingPeople = isLoadingContactsList || (Boolean(tag) && isLoadingMembers);
  const { closeModal, closeModalSync } = useModalDismiss(modalId, isSubmitting);

  const goToStep = (next: TagEditorStep) => {
    setStep(next);
    modals.updateModal({
      modalId,
      title: <TagEditorModalTitle isNew={!tag} step={next} />,
    });
  };

  const selectCustomColor = (next: string) => {
    form.setFieldValue("color", next);
    setCustomColor(next);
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

    const savedLabel = values.label.trim();
    setSubmitLock(true);
    setIsSubmitting(true);

    const loadingId = notifications.show(
      loadingNotificationTemplate({
        description: t("SavingDescription"),
        title: t("SavingTitle"),
      }),
    );

    try {
      const input = { color: values.color, label: savedLabel };
      const { arePeopleSaved } = await saveTagThenPeople({
        savePeople: (saved) => syncMembers(saved.id),
        saveTag: () =>
          tag
            ? updateTagByIdMutation.mutateAsync({ patch: input, tagId: tag.id })
            : createTagMutation.mutateAsync(input),
      });

      notifications.hide(loadingId);
      captureEvent(tag ? "tags:tag_update" : "tags:tag_create");

      if (!arePeopleSaved) {
        notifications.show(
          errorNotificationTemplate({
            description: t(tag ? "UpdatePeopleErrorDescription" : "AddPeopleErrorDescription"),
            title: t(tag ? "UpdatePeopleErrorTitle" : "AddPeopleErrorTitle", { name: savedLabel }),
          }),
        );
        if (tag) {
          // The modal stays open with the picked people, so Save tries again.
          return;
        }
      }
      // After the people are saved, so the list below this dialog already has the tag.
      closeModalSync();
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

  if (step === "color") {
    return (
      <CustomColorStep
        initialColor={customColor ?? color}
        label={label}
        onBack={() => goToStep("tag")}
        onUse={(next) => {
          selectCustomColor(next);
          goToStep("tag");
        }}
      />
    );
  }

  if (step === "people") {
    return (
      <Stack gap="md">
        {isLoadingPeople ? (
          <Center py="xs">
            <Loader size="sm" />
          </Center>
        ) : (
          <PeopleMultiPickerInput
            contacts={pickerContacts}
            contactsHasMore={contactsData?.pagination.hasMore ?? false}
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
        <ModalFooter actionLabel={tCommon("actions.done")} onAction={() => goToStep("tag")} />
      </Stack>
    );
  }

  // The members load in pages, so the count starts from the one that the server gave.
  const { toAdd, toRemove } = diffTagPeople(people);
  const peopleCount = (tag?.contactCount ?? 0) + toAdd.length - toRemove.length;
  const selectedPeople = pickerContacts.filter(({ id }) => selectedIds.includes(id));
  const previewPeople =
    isLoadingPeople && tag ? (tag.previewContacts ?? []) : selectedPeople.slice(0, MAX_FACES);

  return (
    <form noValidate onSubmit={form.onSubmit(handleSave)}>
      <Stack gap="md">
        <TagPreview color={color} label={label} />
        <TextInput
          data-autofocus={tag || options.initialLabel ? undefined : true}
          disabled={isSubmitting}
          label={t("LabelLabel")}
          placeholder={t("LabelPlaceholder")}
          required
          {...form.getInputProps("label")}
        />
        <TagColorField
          customColor={customColor}
          disabled={isSubmitting}
          isPickerOpen={isPickerOpen}
          onChange={(next) => form.setFieldValue("color", next)}
          onCustomColorChange={selectCustomColor}
          onPickerChange={(isOpen) => {
            if (isPhone) {
              goToStep("color");
              return;
            }
            setIsPickerOpen(isOpen);
          }}
          value={color}
        />
        <TagPeopleField
          count={peopleCount}
          disabled={isSubmitting}
          onEdit={() => goToStep("people")}
          people={previewPeople}
        />
        <ModalFooter
          actionDisabled={isSubmitting || !label.trim()}
          actionLabel={tag ? t("SaveButton") : t("CreateButton")}
          actionLeftSection={tag ? undefined : <IconTagPlus size={16} />}
          actionLoading={isSubmitting}
          actionType="submit"
          cancelDisabled={isSubmitting}
          cancelLabel={t("CancelButton")}
          onCancel={closeModal}
          {...(tag
            ? {
                dangerDisabled: isSubmitting,
                dangerLabel: t("DeleteButton"),
                onDanger: () => {
                  closeModalSync();
                  openDeleteTagModal({ label: tag.label, tagId: tag.id });
                },
              }
            : {})}
        />
      </Stack>
    </form>
  );
}

const STEP_ICONS = { color: IconPalette, people: IconUsers, tag: IconTag };

function TagEditorModalTitle({ isNew, step }: { isNew: boolean; step: TagEditorStep }) {
  const t = useTagsSettingsTranslations();
  const titles = {
    color: t("CustomColorTitle"),
    people: t("PeopleWithTagLabel"),
    tag: isNew ? t("CreateTitle") : t("EditTitle"),
  };
  const Icon = isNew && step === "tag" ? IconTagPlus : STEP_ICONS[step];
  return <ModalTitle icon={<Icon size={20} stroke={1.5} />} text={titles[step]} />;
}

/** Edits `tag`, or creates a tag when there is none. */
export function openTagEditorModal(options: TagEditorOptions) {
  const modalId = createModalId("tag-editor");

  modals.open({
    centered: true,
    children: <TagEditorModalBody modalId={modalId} {...options} />,
    modalId,
    size: "md",
    title: <TagEditorModalTitle isNew={!options.tag} step="tag" />,
  });
}
