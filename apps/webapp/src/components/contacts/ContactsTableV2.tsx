"use client";

import { detachPromise } from "@bondery/helpers/async";
import { formatContactName } from "@bondery/helpers/contact";
import {
  type BulkAction,
  DataTable,
  type DataTableLabels,
  type RowAction,
} from "@bondery/mantine-next";
import { type Contact, MAX_VCARD_EXPORT_CONTACTS } from "@bondery/schemas";
import {
  IconArrowMerge,
  IconCalendarPlus,
  IconShare,
  IconTrash,
  IconUsersPlus,
} from "@tabler/icons-react";
import { useState } from "react";
import type { SortOrder } from "@/lib/contacts/table-types";
import {
  useContactsTableTranslations,
  useGroupsPageTranslations,
  useShareContactModalTranslations,
} from "@/lib/i18n/generated/hooks";
import { useContactsTableCopy } from "@/lib/i18n/useContactsTableCopy";
import { useDateFormatter } from "@/lib/i18n/useDateFormatter";
import { DEFAULT_CONTACTS_SORT } from "@/lib/query/contactsListParams";
import { nonEmpty } from "@/lib/shared/nonEmpty";
import type { BulkSelectionAction, ContactsTableV2Props, MenuAction } from "./contacts-table-types";
import { useContactsPhoneList } from "./hooks/useContactsPhoneList";
import { normalizeVisibleColumns, useContactsTableColumns } from "./hooks/useContactsTableColumns";
import { useVcardActions } from "./hooks/useVcardActions";
import { contactRowId, personIdsForRows } from "./utils/contactsSelection";

/**
 * Select all with every match loaded uses loaded contacts minus excludedIds.
 * Each person is included once.
 */
function participantIdsForLoadedSelection(
  contacts: Contact[],
  excludedIds: Set<string> | undefined,
): string[] {
  const participantIds: string[] = [];
  const seenContactIds = new Set<string>();
  for (const contact of contacts) {
    if (excludedIds?.has(contact.id) || seenContactIds.has(contact.id)) {
      continue;
    }
    seenContactIds.add(contact.id);
    participantIds.push(contact.id);
  }
  return participantIds;
}

export type {
  BulkSelectionAction,
  ColumnConfig,
  ColumnKey,
  ContactTableRow,
  MenuAction,
  SortOrder,
  StandardContactActions,
} from "./contacts-table-types";

export default function ContactsTableV2({
  contacts,
  selectedIds,
  isHeaderShown = true,
  headerStickyTop = 0,
  searchPlaceholder,
  searchDefaultValue,
  searchValue,
  toolbarExtra,
  onSearchChange,
  searchLoading,
  columnsForMenu,
  setColumnsForMenu,
  sortOrderForMenu,
  setSortOrderForMenu,
  sortKeys,
  visibleColumns: visibleColumnsProp,
  onSelectAll,
  onSelectOne,
  allSelected,
  someSelected,
  showSelection,
  nonSelectableIds,
  nonSelectableTooltip,
  standardActions,
  menuActions,
  bulkSelectionActions,
  hasMore,
  totalCount,
  onSelectAllTotal,
  onClearSelection,
  phoneDetailFields,
  renderPhoneEmptyState,
  isAllTotalSelected,
  excludedIds,
  disableNameLink,
  noContactsFound,
  noContactsMatchSearch,
  renderLocationCell,
}: ContactsTableV2Props) {
  const { columnDefinitions, sortOptions, buildTableLabels } = useContactsTableCopy();
  const t = useContactsTableTranslations();
  const tShare = useShareContactModalTranslations();
  const tGroups = useGroupsPageTranslations();
  const formatter = useDateFormatter();
  const [searchIsActive, setSearchIsActive] = useState(() =>
    Boolean(searchValue ?? searchDefaultValue),
  );

  const handleSearchChange = (value: string) => {
    setSearchIsActive(value.length > 0);
    onSearchChange?.(value);
  };

  const formatDate = (date: Date) => formatter.formatDate(date, "short");
  const phoneListOptions = useContactsPhoneList({
    detailFields: phoneDetailFields,
    isSearching: Boolean(searchValue ?? searchDefaultValue),
    renderEmptyState: renderPhoneEmptyState,
    sort: sortOrderForMenu ?? DEFAULT_CONTACTS_SORT,
  });

  const vcardActions = useVcardActions();
  const peopleForIds = (contactIds: string[]) => {
    const contactsById = new Map(contacts.map((contact) => [contact.id, contact]));
    return contactIds.map((id) => contactsById.get(id) ?? { id });
  };

  const standardMenuActions: MenuAction[] = [];
  if (standardActions?.onShare) {
    standardMenuActions.push({
      icon: <IconShare size={14} />,
      key: "share",
      label: tShare("ActionLabelMenu"),
      onClick: (contactId) => standardActions.onShare?.(contactId),
    });
  }
  if (standardActions) {
    standardMenuActions.push(
      ...vcardActions.map(({ icon: Icon, key, label, run }) => ({
        icon: <Icon size={14} />,
        key,
        label,
        onClick: (contactId: string) => detachPromise(run(peopleForIds([contactId]))),
      })),
    );
  }
  if (standardActions?.onMergeOne) {
    standardMenuActions.push({
      icon: <IconArrowMerge size={14} />,
      key: "mergeWith",
      label: nonEmpty(standardActions.mergeMenuLabel) ?? t("MergeMenu"),
      onClick: (contactId) => standardActions.onMergeOne?.(contactId),
    });
  }
  if (standardActions?.onAddToGroupsOne) {
    standardMenuActions.push({
      icon: <IconUsersPlus size={14} />,
      key: "addToGroups",
      label: nonEmpty(standardActions.addToGroupsMenuLabel) ?? t("EditGroupsMenu"),
      onClick: (contactId) => standardActions.onAddToGroupsOne?.(contactId),
    });
  }
  const standardDeleteMenuAction: MenuAction | null = standardActions?.onDeleteOne
    ? {
        color: "red",
        icon: <IconTrash size={14} />,
        key: "deleteContact",
        label: nonEmpty(standardActions.deleteMenuLabel) ?? t("Delete"),
        onClick: (contactId) => standardActions.onDeleteOne?.(contactId),
      }
    : null;

  /** These actions need the id of each person, and Select all includes people that are not loaded. */
  const needsLoadedPeople = Boolean(isAllTotalSelected && hasMore);
  const selectedPersonIds = isAllTotalSelected
    ? participantIdsForLoadedSelection(contacts, excludedIds)
    : personIdsForRows(contacts, selectedIds ?? []);

  const standardBulkSelectionActions: BulkSelectionAction[] = [];
  if (standardActions?.onCreateInteractionSelected) {
    standardBulkSelectionActions.push({
      disabled: needsLoadedPeople,
      disabledTooltip: t("LogInteractionSelectLoadedTooltip"),
      icon: <IconCalendarPlus size={16} />,
      key: "createInteraction",
      label: t("LogInteractionBulk"),
      onClick: () => {
        if (!needsLoadedPeople) {
          standardActions.onCreateInteractionSelected?.(selectedPersonIds);
        }
      },
      phonePlacement: "bar",
    });
  }
  if (standardActions?.onMergeSelected) {
    standardBulkSelectionActions.push({
      disabled: Boolean(isAllTotalSelected) || selectedPersonIds.length !== 2,
      disabledTooltip: t("MergeExactlyTwoTooltip"),
      icon: <IconArrowMerge size={16} />,
      key: "mergeSelected",
      label: nonEmpty(standardActions.mergeBulkLabel) ?? t("MergeBulk"),
      onClick: () => {
        const [first, second] = selectedPersonIds;
        if (first !== undefined && second !== undefined) {
          standardActions.onMergeSelected?.(first, second);
        }
      },
      phonePlacement: "menu",
    });
  }
  if (standardActions?.onAddToGroupsSelected) {
    standardBulkSelectionActions.push({
      disabled: needsLoadedPeople,
      disabledTooltip: t("LogInteractionSelectLoadedTooltip"),
      icon: <IconUsersPlus size={16} />,
      key: "addSelectedToGroups",
      label: nonEmpty(standardActions.addToGroupsBulkLabel) ?? t("EditGroupsBulk"),
      onClick: () => {
        if (!needsLoadedPeople) {
          standardActions.onAddToGroupsSelected?.(selectedPersonIds);
        }
      },
      phonePlacement: "bar",
    });
  }
  if (standardActions?.onShare) {
    standardBulkSelectionActions.push({
      disabled: Boolean(isAllTotalSelected) || selectedPersonIds.length !== 1,
      disabledTooltip: t("ShareSelectPersonTooltip"),
      icon: <IconShare size={16} />,
      key: "shareSelected",
      label: t("ShareBulk"),
      onClick: () => {
        const [personId] = selectedPersonIds;
        if (personId !== undefined) {
          standardActions.onShare?.(personId);
        }
      },
      phonePlacement: "menu",
    });
  }
  if (standardActions) {
    const selectedCount = isAllTotalSelected
      ? (totalCount ?? contacts.length) - (excludedIds?.size ?? 0)
      : selectedPersonIds.length;
    const isOverLimit = selectedCount > MAX_VCARD_EXPORT_CONTACTS;
    standardBulkSelectionActions.push(
      ...vcardActions.map(({ icon: Icon, isPending, key, label, run }) => ({
        disabled: isOverLimit || needsLoadedPeople,
        disabledTooltip: isOverLimit
          ? `${selectedCount} / ${tGroups("ContactCount", { count: MAX_VCARD_EXPORT_CONTACTS })}`
          : t("LogInteractionSelectLoadedTooltip"),
        icon: <Icon size={16} />,
        key: `${key}Selected`,
        label,
        loading: isPending,
        onClick: () => detachPromise(run(peopleForIds(selectedPersonIds))),
        phonePlacement: "menu" as const,
      })),
    );
  }
  const standardDeleteBulkAction: BulkSelectionAction | null = standardActions?.onDeleteSelected
    ? {
        color: "red",
        icon: <IconTrash size={16} />,
        key: "deleteSelected",
        label: nonEmpty(standardActions.deleteBulkLabel) ?? t("Delete"),
        loading: standardActions.isDeleteSelectedLoading,
        onClick: () => {
          standardActions.onDeleteSelected?.(selectedPersonIds);
        },
        phonePlacement: "bar",
      }
    : null;

  const effectiveMenuActions: MenuAction[] = [
    ...(menuActions ?? []),
    ...standardMenuActions,
    ...(standardDeleteMenuAction ? [standardDeleteMenuAction] : []),
  ];
  const effectiveBulkSelectionActions: BulkSelectionAction[] = [
    ...standardBulkSelectionActions,
    ...(bulkSelectionActions ?? []),
    ...(standardDeleteBulkAction ? [standardDeleteBulkAction] : []),
  ];

  const normalizedColumns = normalizeVisibleColumns(visibleColumnsProp, columnDefinitions);

  const sourceColumns = columnsForMenu ?? normalizedColumns;

  const tableColumns = useContactsTableColumns({
    disableNameLink,
    formatDate,
    renderLocationCell,
    sourceColumns,
  });

  const rowActions: RowAction<Contact>[] = effectiveMenuActions.map((action) => ({
    color: action.color,
    disabled: action.disabled,
    disabledTooltip: action.disabledTooltip,
    icon: action.icon,
    key: action.key,
    label: action.label,
    onClick: (contact) => action.onClick(contact.id),
  }));

  const bulkActions: BulkAction[] = effectiveBulkSelectionActions.map((action) => ({
    color: action.color,
    disabled: action.disabled,
    disabledTooltip: action.disabledTooltip,
    icon: action.icon,
    key: action.key,
    label: action.label,
    loading: action.loading,
    onClick: action.onClick,
    phonePlacement: action.phonePlacement ?? "menu",
    variant: action.variant,
  }));

  const labels: DataTableLabels = buildTableLabels({
    emptyStateMessage: searchIsActive ? noContactsMatchSearch : noContactsFound,
    searchPlaceholder,
  });

  const allTotalSelected = isAllTotalSelected ?? false;
  const offeredSortOptions = sortKeys
    ? sortOptions.filter((option) => sortKeys.includes(option.key))
    : sortOptions;

  return (
    <DataTable<Contact, SortOrder>
      allSelected={allSelected}
      allTotalSelected={allTotalSelected}
      bulkActions={bulkActions.length > 0 ? bulkActions : undefined}
      columns={tableColumns}
      currentSort={sortOrderForMenu}
      data={contacts}
      excludedIds={excludedIds}
      getCountId={(contact) => contact.id}
      getRowId={contactRowId}
      getRowSelectionAriaLabel={(contact) => `Select ${formatContactName(contact)}`}
      headerContent={null}
      isSortActive={sortOrderForMenu !== undefined && sortOrderForMenu !== DEFAULT_CONTACTS_SORT}
      labels={labels}
      nonSelectableIds={nonSelectableIds}
      nonSelectableTooltip={nonSelectableTooltip}
      onClearSelection={onClearSelection}
      onColumnsChange={
        setColumnsForMenu
          ? (nextColumns) => {
              setColumnsForMenu(
                nextColumns.map((column) => ({
                  fixed: column.fixed,
                  icon: column.icon,
                  key: column.key as import("@/lib/contacts/table-types").ColumnKey,
                  label: column.label,
                  visible: column.visible,
                })),
              );
            }
          : undefined
      }
      onSearchChange={handleSearchChange}
      onSelectAll={showSelection ? onSelectAll : undefined}
      onSelectAllTotal={onSelectAllTotal}
      onSelectOne={showSelection ? onSelectOne : undefined}
      onSortChange={setSortOrderForMenu}
      phoneList={phoneListOptions}
      rowActions={rowActions.length > 0 ? rowActions : undefined}
      searchLoading={searchLoading}
      searchValue={searchValue ?? searchDefaultValue}
      selectedIds={selectedIds}
      showHeader={isHeaderShown}
      showSelectAll={showSelection}
      someSelected={someSelected}
      sortOptions={sortOrderForMenu && setSortOrderForMenu ? offeredSortOptions : undefined}
      stickyHeaderOffset={headerStickyTop}
      toolbarExtra={toolbarExtra}
      totalCount={totalCount}
    />
  );
}
