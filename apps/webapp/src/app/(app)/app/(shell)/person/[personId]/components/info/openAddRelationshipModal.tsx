"use client";

import {
  ModalFooter,
  ModalTitle,
  type PeoplePickerOnSearch,
  PersonChip,
} from "@bondery/mantine-next";
import type { ContactPreview, RelationshipType } from "@bondery/schemas";
import { Group, Stack, Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { IconUsers } from "@tabler/icons-react";
import { type FormEvent, useState } from "react";
import {
  SearchableOptionSelect,
  type SearchableOptionSelectOption,
} from "@/components/shared/SearchableOptionSelect";
import {
  useCommonTranslations,
  usePersonRelationshipsTranslations,
} from "@/lib/i18n/generated/hooks";
import { createModalId, useModalDismiss } from "@/lib/modals";
import { DEBOUNCE_MS } from "@/lib/platform/config";

interface AddRelationshipModalOptions {
  contactsHasMore: boolean;
  currentPerson: ContactPreview;
  /** Saves the relationship and reports failures. The form stays open when it gives `false`. */
  onAdd: (relationshipType: RelationshipType, relatedPersonId: string) => Promise<boolean>;
  onSearch: PeoplePickerOnSearch<ContactPreview>;
  selectablePeople: ContactPreview[];
  typeOptions: SearchableOptionSelectOption[];
}

function AddRelationshipModalTitle() {
  const t = usePersonRelationshipsTranslations();
  return <ModalTitle icon={<IconUsers size={24} />} text={t("AddRelationshipAction")} />;
}

function AddRelationshipForm({
  contactsHasMore,
  currentPerson,
  modalId,
  onAdd,
  onSearch,
  selectablePeople,
  typeOptions,
}: AddRelationshipModalOptions & { modalId: string }) {
  const t = usePersonRelationshipsTranslations();
  const tCommon = useCommonTranslations();
  const [type, setType] = useState<RelationshipType | null>(null);
  const [relatedPerson, setRelatedPerson] = useState<ContactPreview | null>(null);
  /** People from a search. The list that the page loads does not hold everyone. */
  const [foundPeople, setFoundPeople] = useState<ContactPreview[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { closeModal } = useModalDismiss(modalId, isSubmitting);
  const people = selectablePeople.filter((person) => person.id !== currentPerson.id);
  const typeLabel = typeOptions.find((option) => option.value === type)?.label;

  const handleSearch: PeoplePickerOnSearch<ContactPreview> = async (query, paging) => {
    const page = await onSearch(query, paging);
    setFoundPeople((previous) => [...previous, ...page.contacts]);
    return page;
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!(type && relatedPerson)) {
      return;
    }
    setIsSubmitting(true);
    const isSaved = await onAdd(type, relatedPerson.id);
    setIsSubmitting(false);
    if (isSaved) {
      closeModal();
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <Stack gap="md">
        <Stack align="flex-start" gap={4}>
          <Text fw={500} size="sm">
            {t("RelatedPersonLabel")}
          </Text>
          <PersonChip
            contactsHasMore={contactsHasMore}
            disabled={isSubmitting}
            isSelectable
            loadingMoreLabel={t("LoadingMoreLabel")}
            loadMoreErrorLabel={t("LoadMoreError")}
            loadMoreRetryLabel={t("LoadMoreRetry")}
            noResultsLabel={t("NoPeopleFound")}
            onSearch={handleSearch}
            onSelectPerson={(personId) =>
              setRelatedPerson(
                [...people, ...foundPeople].find((person) => person.id === personId) ?? null,
              )
            }
            people={people}
            person={relatedPerson}
            placeholder={t("RelatedPersonPlaceholder")}
            searchDebounceMs={DEBOUNCE_MS.search}
            searchingLabel={t("SearchingLabel")}
            searchPlaceholder={t("SearchPlaceholder")}
            showChevronWhenEmpty
          />
        </Stack>
        <SearchableOptionSelect
          ariaLabel={t("RelationshipTypeLabel")}
          disabled={isSubmitting}
          label={t("RelationshipTypeLabel")}
          onChange={(value) => setType(value as RelationshipType)}
          options={typeOptions}
          placeholder={t("RelationshipTypePlaceholder")}
          searchPlaceholder={tCommon("actions.search")}
          value={type ?? ""}
        />
        {/* The same sentence as on the card, so the direction is clear before the save. */}
        {typeLabel && relatedPerson ? (
          <Group gap="xs">
            <PersonChip disabled person={currentPerson} />
            <Text c="dimmed" size="sm">
              {t("IsLabel")}
            </Text>
            <Text fw={500} size="sm">
              {typeLabel}
            </Text>
            <Text c="dimmed" size="sm">
              {t("OfLabel")}
            </Text>
            <PersonChip disabled person={relatedPerson} />
          </Group>
        ) : null}
        <ModalFooter
          actionDisabled={!(type && relatedPerson) || isSubmitting}
          actionLabel={tCommon("actions.save")}
          actionLoading={isSubmitting}
          actionType="submit"
          cancelDisabled={isSubmitting}
          cancelLabel={tCommon("actions.cancel")}
          onCancel={closeModal}
        />
      </Stack>
    </form>
  );
}

/** Adds a relationship. A dialog on desktop, a sheet on a phone. */
export function openAddRelationshipModal(options: AddRelationshipModalOptions) {
  const modalId = createModalId("add-relationship");

  modals.open({
    children: <AddRelationshipForm {...options} modalId={modalId} />,
    modalId,
    title: <AddRelationshipModalTitle />,
  });
}
