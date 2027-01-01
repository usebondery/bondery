"use client";

import { formatContactName } from "@bondery/helpers/contact";
import type { Contact, MapPin } from "@bondery/schemas";
import { useDebouncedCallback } from "@mantine/hooks";
import { useState } from "react";
import { openMergeWithModal } from "@/app/(app)/app/(shell)/people/components/modals/openMergeWithModal";
import type { ContactTableRow, SortOrder } from "@/components/contacts/ContactsTableV2";
import { useContactsSelection } from "@/components/contacts/hooks/useContactsSelection";
import { openDeleteContactModal } from "@/components/contacts/openDeleteContactModal";
import { openDeleteContactsModal } from "@/components/contacts/openDeleteContactsModal";
import { contactRowId } from "@/components/contacts/utils/contactsSelection";
import { usePeoplePageTranslations } from "@/lib/i18n/generated/hooks";
import { DEBOUNCE_MS } from "@/lib/platform/config";
import { sortPins } from "../utils/mapPins";
import type { MapView } from "../utils/types";

/** A pin has no date of creation, and an address has no last interaction. */
const SORT_KEYS: Record<MapView, readonly SortOrder[]> = {
  addresses: ["nameAsc", "nameDesc", "surnameAsc", "surnameDesc"],
  locations: [
    "nameAsc",
    "nameDesc",
    "surnameAsc",
    "surnameDesc",
    "interactionDesc",
    "interactionAsc",
  ],
};

interface UseMapPinsTableOptions {
  addressContactRows: ContactTableRow[];
  view: MapView;
  visibleLocationPins: MapPin[];
}

function filterRows(rows: ContactTableRow[], tableSearch: string): ContactTableRow[] {
  const needle = tableSearch.trim().toLowerCase();
  return needle
    ? rows.filter((row) => formatContactName(row).toLowerCase().includes(needle))
    : rows;
}

/** One person can have several addresses. A dialog about people lists each person once. */
function uniquePeople(rows: ContactTableRow[]): Contact[] {
  return [...new Map(rows.map((row) => [row.id, row])).values()];
}

/** Rows, search, sort, selection and row actions for the table under the map. */
export function useMapPinsTable({
  addressContactRows,
  view,
  visibleLocationPins,
}: UseMapPinsTableOptions) {
  const tPeople = usePeoplePageTranslations();

  const [tableSearch, setTableSearch] = useState("");
  const [chosenSortOrder, setSortOrder] = useState<SortOrder>("nameAsc");
  const sortKeys = SORT_KEYS[view];
  const sortOrder = sortKeys.includes(chosenSortOrder) ? chosenSortOrder : "nameAsc";

  const handleTableSearch = useDebouncedCallback(
    (query: string) => setTableSearch(query),
    DEBOUNCE_MS.tableSearch,
  );

  const viewRows =
    view === "addresses" ? addressContactRows : (visibleLocationPins as ContactTableRow[]);
  const contacts = sortPins(filterRows(viewRows, tableSearch), sortOrder);
  const rowIds = contacts.map(contactRowId);

  const {
    allSelected,
    clearSelection,
    handleSelectAll,
    handleSelectOne,
    selectedIds: everySelectedId,
  } = useContactsSelection({ rowIds, totalCount: rowIds.length });
  // The table lists what the map shows. A row that left the map is not acted on.
  const selectedIds = new Set(rowIds.filter((rowId) => everySelectedId.has(rowId)));

  const handleDeleteContact = (contactId: string) => {
    const target = contacts.find((contact) => contact.id === contactId);
    openDeleteContactModal({
      contactId,
      contactName: target ? formatContactName(target) : tPeople("ThisContactFallback"),
      onDeleted: async () => clearSelection(),
    });
  };

  const handleBulkDelete = (contactIds: string[]) => {
    openDeleteContactsModal({
      contactIds,
      onDeleted: async () => clearSelection(),
    });
  };

  const openMergeModal = (leftPersonId: string, rightPersonId?: string, lockBoth?: boolean) => {
    openMergeWithModal({
      contacts: uniquePeople(viewRows),
      disableLeftPicker: true,
      disableRightPicker: Boolean(lockBoth),
      leftPersonId,
      rightPersonId,
    });
  };

  return {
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
    someSelected: selectedIds.size > 0 && !allSelected,
    sortKeys,
    sortOrder,
  };
}
