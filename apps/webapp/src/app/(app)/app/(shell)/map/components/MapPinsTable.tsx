"use client";

import { Badge, Group, Text, Tooltip } from "@mantine/core";
import type { Dispatch, SetStateAction } from "react";
import { ContactsTableCard } from "@/components/contacts/ContactsTableCard";
import ContactsTable, {
  type ColumnConfig,
  type ContactTableRow,
} from "@/components/contacts/ContactsTableV2";
import { useMapPageTranslations } from "@/lib/i18n/generated/hooks";
import type { useMapPinsTable } from "../hooks/useMapPinsTable";
import { ADDRESS_TYPE_COLOR } from "../utils/mapConstants";
import { buildPinRowActions } from "../utils/pinRowActions";
import type { MapView } from "../utils/types";

/** On a map the place tells people apart, so it comes before the headline. */
const MAP_PHONE_DETAIL_FIELDS = ["location", "headline"] as const;

interface MapPinsTableProps {
  columns: ColumnConfig[];
  isFetching: boolean;
  setColumns: Dispatch<SetStateAction<ColumnConfig[]>>;
  table: ReturnType<typeof useMapPinsTable>;
  view: MapView;
  visibleColumns: ColumnConfig[];
}

/** Address category badge in front of the formatted address. */
function renderAddressLocationCell(contact: ContactTableRow) {
  const type = contact._addressType;
  const address = contact.location ? contact.location : "—";
  return (
    <Group gap={6} style={{ minWidth: 0 }} wrap="nowrap">
      <Badge
        color={ADDRESS_TYPE_COLOR[type ?? "other"] ?? "gray"}
        size="xs"
        style={{ flexShrink: 0 }}
        variant="light"
      >
        {type}
      </Badge>
      <Tooltip label={address}>
        <Text lineClamp={1} size="sm">
          {address}
        </Text>
      </Tooltip>
    </Group>
  );
}

/** Table of the pins currently visible on the map, for the locations or addresses view. */
export function MapPinsTable({
  columns,
  isFetching,
  setColumns,
  table,
  view,
  visibleColumns,
}: MapPinsTableProps) {
  const t = useMapPageTranslations();
  const {
    allSelected,
    clearSelection,
    contacts,
    handleBulkDelete,
    handleDeleteContact,
    handleSelectAll,
    handleSelectOne,
    handleTableSearch,
    openMergeModal,
    selectedIds,
    setSortOrder,
    someSelected,
    sortKeys,
    sortOrder,
  } = table;

  const isAddressView = view === "addresses";

  return (
    <ContactsTableCard>
      <ContactsTable
        allSelected={allSelected}
        columnsForMenu={columns}
        contacts={contacts}
        isHeaderShown={true}
        noContactsFound={t(isAddressView ? "NoAddressesFound" : "NoContactsFound")}
        noContactsMatchSearch={t(
          isAddressView ? "NoAddressesMatchSearch" : "NoContactsMatchSearch",
        )}
        onClearSelection={clearSelection}
        onSearchChange={handleTableSearch}
        onSelectAll={handleSelectAll}
        onSelectOne={handleSelectOne}
        phoneDetailFields={MAP_PHONE_DETAIL_FIELDS}
        renderLocationCell={isAddressView ? renderAddressLocationCell : undefined}
        searchLoading={isFetching}
        selectedIds={selectedIds}
        setColumnsForMenu={setColumns}
        setSortOrderForMenu={setSortOrder}
        showSelection
        someSelected={someSelected}
        sortKeys={sortKeys}
        sortOrderForMenu={sortOrder}
        standardActions={buildPinRowActions({
          contacts,
          onDeleteOne: handleDeleteContact,
          onDeleteSelected: handleBulkDelete,
          onMergeOne: (contactId) => openMergeModal(contactId),
          onMergeSelected: (leftContactId, rightContactId) =>
            openMergeModal(leftContactId, rightContactId, true),
        })}
        visibleColumns={visibleColumns}
      />
    </ContactsTableCard>
  );
}
