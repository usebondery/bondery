// biome-ignore-all lint/nursery/useReactCompiler: intentional ref sync and controlled local state for React Compiler
"use client";

import { filterBySearchQuery } from "@bondery/helpers";
import { detachPromise } from "@bondery/helpers/async";
import {
  type PeoplePickerOnSearch,
  PersonChip,
  RowActionsMenu,
  SearchableComboboxPicker,
  SearchableComboboxPickerOption,
} from "@bondery/mantine-next";
import type {
  ContactPreview,
  ContactRelationshipWithPeople,
  RelationshipType,
} from "@bondery/schemas";
import { Card, Group, Stack, Text } from "@mantine/core";
import { IconTrash, IconUsers } from "@tabler/icons-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { searchContactsPage } from "@/lib/contacts/searchContacts";
import {
  useCommonTranslations,
  usePersonRelationshipsTranslations,
} from "@/lib/i18n/generated/hooks";
import { DEBOUNCE_MS, RELATIONSHIP_TYPE_OPTIONS } from "@/lib/platform/config";
import { nonEmpty } from "@/lib/shared/nonEmpty";
import { openAddRelationshipModal } from "./openAddRelationshipModal";
import { PersonFactsSection } from "./PersonFactsSection";

interface ContactRelationshipsSectionProps {
  contactsHasMore?: boolean;
  currentPerson: ContactPreview;
  isSubmitting: boolean;
  /** Gives `false` after a failure, which it reports itself. */
  onAddRelationship: (
    relationshipType: RelationshipType,
    relatedPersonId: string,
  ) => Promise<boolean>;
  onDeleteRelationship: (relationshipId: string) => Promise<void>;
  onUpdateRelationship: (
    relationshipId: string,
    relationshipType: RelationshipType,
    relatedPersonId: string,
  ) => Promise<void>;
  relationships: ContactRelationshipWithPeople[];
  selectablePeople: ContactPreview[];
}

function getPerspectiveType(
  relationshipType: RelationshipType,
  isSourcePerspective: boolean,
): RelationshipType {
  if (isSourcePerspective) {
    return relationshipType;
  }

  if (relationshipType === "parent") {
    return "child";
  }
  if (relationshipType === "child") {
    return "parent";
  }
  if (relationshipType === "guardian") {
    return "dependent";
  }
  if (relationshipType === "dependent") {
    return "guardian";
  }

  return relationshipType;
}

type RelationshipOption = { icon?: ReactNode; label: string; value: string };

type RelationshipCardRowBaseProps = {
  actionsLabel: string;
  contactsHasMore?: boolean;
  currentPerson: ContactPreview;
  initialRelatedPerson?: ContactPreview;
  initialRelationshipType?: RelationshipType;
  isLabel: string;
  isSubmitting: boolean;
  loadingMoreLabel: string;
  loadMoreErrorLabel: string;
  loadMoreRetryLabel: string;
  noPeopleFound: string;
  ofLabel: string;
  onDelete: () => void;
  onUpdate?: (relationshipType: RelationshipType, relatedPersonId: string) => Promise<void>;
  relatedPersonPlaceholder: string;
  relationshipTypeOptions: RelationshipOption[];
  relationshipTypePlaceholder: string;
  removeActionLabel: string;
  searchingLabel: string;
  searchPlaceholder: string;
  selectablePeople: ContactPreview[];
};

type RelationshipCardRowProps = RelationshipCardRowBaseProps &
  (
    | {
        onSearch: PeoplePickerOnSearch<ContactPreview>;
        searchDebounceMs: number;
      }
    | {
        onSearch?: never;
        searchDebounceMs?: never;
      }
  );

function RelationshipCardRow({
  actionsLabel,
  contactsHasMore = false,
  currentPerson,
  selectablePeople,
  relationshipTypeOptions,
  isSubmitting,
  relationshipTypePlaceholder,
  relatedPersonPlaceholder,
  searchPlaceholder,
  searchingLabel,
  loadingMoreLabel,
  loadMoreErrorLabel,
  loadMoreRetryLabel,
  noPeopleFound,
  isLabel,
  ofLabel,
  initialRelationshipType,
  initialRelatedPerson,
  removeActionLabel,
  onUpdate,
  onDelete,
  onSearch,
  searchDebounceMs,
}: RelationshipCardRowProps) {
  const tCommon = useCommonTranslations();
  const [relationshipType, setRelationshipType] = useState<RelationshipType | null>(
    nonEmpty(initialRelationshipType) ?? null,
  );
  const [relatedPersonId, setRelatedPersonId] = useState<string | null>(
    nonEmpty(initialRelatedPerson?.id) ?? null,
  );
  const knownRelatedPeopleRef = useRef<Map<string, ContactPreview>>(new Map());

  const selectableRelatedPeople = selectablePeople.filter(
    (candidate) => candidate.id !== currentPerson.id,
  );

  useEffect(() => {
    for (const p of selectableRelatedPeople) {
      knownRelatedPeopleRef.current.set(p.id, p);
    }
  }, [selectableRelatedPeople]);

  useEffect(() => {
    if (initialRelatedPerson) {
      knownRelatedPeopleRef.current.set(initialRelatedPerson.id, initialRelatedPerson);
    }
  }, [initialRelatedPerson]);

  const localHandleSearch: PeoplePickerOnSearch<ContactPreview> = async (query, paging) => {
    if (!onSearch) {
      return { contacts: [], hasMore: false };
    }
    const search: PeoplePickerOnSearch<ContactPreview> = onSearch;
    const page = await search(query, paging);
    for (const r of page.contacts) {
      knownRelatedPeopleRef.current.set(r.id, r);
    }
    return page;
  };

  const relatedPerson = relatedPersonId
    ? (selectableRelatedPeople.find((candidate) => candidate.id === relatedPersonId) ??
      knownRelatedPeopleRef.current.get(relatedPersonId) ??
      null)
    : null;

  const handleSelectRelatedPerson = (nextPersonId: string) => {
    if (!nextPersonId) {
      return;
    }

    setRelatedPersonId(nextPersonId);

    if (onUpdate && relationshipType && nextPersonId !== initialRelatedPerson?.id) {
      detachPromise(onUpdate(relationshipType, nextPersonId));
    }
  };

  const selectedTypeOption = relationshipTypeOptions.find(
    (option) => option.value === relationshipType,
  );

  const relatedPersonChip =
    onSearch !== null &&
    onSearch !== undefined &&
    searchDebounceMs !== null &&
    searchDebounceMs !== undefined ? (
      <PersonChip
        contactsHasMore={contactsHasMore}
        disabled={isSubmitting}
        isSelectable
        loadingMoreLabel={loadingMoreLabel}
        loadMoreErrorLabel={loadMoreErrorLabel}
        loadMoreRetryLabel={loadMoreRetryLabel}
        noResultsLabel={noPeopleFound}
        onSearch={localHandleSearch}
        onSelectPerson={handleSelectRelatedPerson}
        people={selectableRelatedPeople}
        person={relatedPerson}
        placeholder={relatedPersonPlaceholder}
        searchDebounceMs={searchDebounceMs}
        searchingLabel={searchingLabel}
        searchPlaceholder={searchPlaceholder}
        showChevronWhenEmpty
      />
    ) : (
      <PersonChip
        disabled={isSubmitting}
        isSelectable
        loadingMoreLabel={loadingMoreLabel}
        loadMoreErrorLabel={loadMoreErrorLabel}
        loadMoreRetryLabel={loadMoreRetryLabel}
        noResultsLabel={noPeopleFound}
        onSelectPerson={handleSelectRelatedPerson}
        people={selectableRelatedPeople}
        person={relatedPerson}
        placeholder={relatedPersonPlaceholder}
        searchingLabel={searchingLabel}
        searchPlaceholder={searchPlaceholder}
        showChevronWhenEmpty
      />
    );

  return (
    <Card padding="md" pe={{ base: 0, sm: "xs" }} radius="md" shadow="none" withBorder>
      <Group align="center" gap="sm" wrap="nowrap">
        <Group align="center" flex={1} gap="sm" miw={0} wrap="wrap">
          <PersonChip disabled person={currentPerson} />

          <Text c="dimmed" size="sm">
            {isLabel}
          </Text>

          <SearchableComboboxPicker
            ariaLabel={relationshipTypePlaceholder}
            disabled={isSubmitting}
            dropdownWidth={220}
            onChange={(next) => {
              const nextType = next as RelationshipType;
              setRelationshipType(nextType);

              if (onUpdate && relatedPersonId) {
                detachPromise(onUpdate(nextType, relatedPersonId));
              }
            }}
            renderOptions={({ query, selectedValue }) =>
              filterBySearchQuery(relationshipTypeOptions, query, (option) => [option.label]).map(
                (option) => (
                  <SearchableComboboxPickerOption
                    icon={option.icon}
                    isSelected={option.value === selectedValue}
                    key={option.value}
                    main={option.label}
                    value={option.value}
                  />
                ),
              )
            }
            searchPlaceholder={tCommon("actions.search")}
            size="sm"
            targetFallback={
              <Text c="dimmed" size="sm">
                {relationshipTypePlaceholder}
              </Text>
            }
            targetItem={
              relationshipType
                ? {
                    icon: selectedTypeOption?.icon,
                    main: selectedTypeOption?.label ?? relationshipType,
                  }
                : undefined
            }
            value={relationshipType ?? ""}
          />

          <Text c="dimmed" size="sm">
            {ofLabel}
          </Text>

          {relatedPersonChip}
        </Group>
        <RowActionsMenu
          actionGroups={[
            [
              {
                color: "red",
                disabled: isSubmitting,
                icon: <IconTrash size={16} />,
                key: "remove",
                label: removeActionLabel,
                onClick: onDelete,
              },
            ],
          ]}
          label={actionsLabel}
          sheetIcon={selectedTypeOption?.icon ?? <IconUsers size={24} />}
          title={selectedTypeOption?.label ?? relationshipTypePlaceholder}
        />
      </Group>
    </Card>
  );
}

export function ContactRelationshipsSection({
  contactsHasMore = false,
  currentPerson,
  selectablePeople,
  relationships,
  isSubmitting,
  onAddRelationship,
  onUpdateRelationship,
  onDeleteRelationship,
}: ContactRelationshipsSectionProps) {
  const t = usePersonRelationshipsTranslations();

  const relationshipTypeOptions = RELATIONSHIP_TYPE_OPTIONS.map((typeOption) => ({
    icon: typeOption.emoji,
    label: t(`Types.${typeOption.value}`),
    value: typeOption.value,
  }));

  const handleSearch: PeoplePickerOnSearch<ContactPreview> = async (query, paging) => {
    const page = await searchContactsPage(query, paging);
    return {
      contacts: page.contacts.filter((c) => c.id !== currentPerson.id),
      hasMore: page.hasMore,
    };
  };

  return (
    <PersonFactsSection
      addLabel={t("AddRelationshipAction")}
      emptyText={t("Empty")}
      isBusy={isSubmitting}
      onAdd={() =>
        openAddRelationshipModal({
          contactsHasMore,
          currentPerson,
          onAdd: onAddRelationship,
          onSearch: handleSearch,
          selectablePeople,
          typeOptions: relationshipTypeOptions,
        })
      }
      title={t("Title")}
    >
      {relationships.length > 0 ? (
        <Stack gap="xs">
          {relationships.map((relationship) => {
            const isSourcePerspective = relationship.sourcePersonId === currentPerson.id;
            const relatedPerson = isSourcePerspective
              ? relationship.targetPerson
              : relationship.sourcePerson;
            const perspectiveType = getPerspectiveType(
              relationship.relationshipType,
              isSourcePerspective,
            );

            return (
              <RelationshipCardRow
                actionsLabel={t("ActionsLabel", {
                  name: `${relatedPerson.firstName} ${relatedPerson.lastName ?? ""}`.trim(),
                })}
                contactsHasMore={contactsHasMore}
                currentPerson={currentPerson}
                initialRelatedPerson={relatedPerson}
                initialRelationshipType={perspectiveType}
                isLabel={t("IsLabel")}
                isSubmitting={isSubmitting}
                key={relationship.id}
                loadingMoreLabel={t("LoadingMoreLabel")}
                loadMoreErrorLabel={t("LoadMoreError")}
                loadMoreRetryLabel={t("LoadMoreRetry")}
                noPeopleFound={t("NoPeopleFound")}
                ofLabel={t("OfLabel")}
                onDelete={() => onDeleteRelationship(relationship.id)}
                onSearch={handleSearch}
                onUpdate={(nextType, nextPersonId) =>
                  onUpdateRelationship(relationship.id, nextType, nextPersonId)
                }
                relatedPersonPlaceholder={t("RelatedPersonPlaceholder")}
                relationshipTypeOptions={relationshipTypeOptions}
                relationshipTypePlaceholder={t("RelationshipTypePlaceholder")}
                removeActionLabel={t("RemoveAction")}
                searchDebounceMs={DEBOUNCE_MS.search}
                searchingLabel={t("SearchingLabel")}
                searchPlaceholder={t("SearchPlaceholder")}
                selectablePeople={selectablePeople}
              />
            );
          })}
        </Stack>
      ) : null}
    </PersonFactsSection>
  );
}
