import type { Contact } from "@bondery/schemas";
import type { ContactTableRow } from "../contacts-table-types";

interface ToggleOptions {
  id: string;
  index?: number;
  /** Rows in the order that the table shows them. */
  rowIds: string[];
  shiftKey?: boolean;
  totalCount: number;
}

function withToggled(ids: Set<string>, id: string): Set<string> {
  const next = new Set(ids);
  if (!next.delete(id)) {
    next.add(id);
  }
  return next;
}

/**
 * What is selected in a people table. After Select all, `isAllTotalSelected` stands for every match,
 * loaded or not, and `excludedIds` holds the rows that were taken out again.
 */
export interface ContactsSelection {
  excludedIds: Set<string>;
  isAllTotalSelected: boolean;
  lastIndex: number | null;
  selectedIds: Set<string>;
}

export const EMPTY_SELECTION: ContactsSelection = {
  excludedIds: new Set(),
  isAllTotalSelected: false,
  lastIndex: null,
  selectedIds: new Set(),
};

/** Id of a row. An address row has its own key, because one person can have several addresses. */
export function contactRowId(contact: ContactTableRow): string {
  return contact._rowKey ?? contact.id;
}

export function isRowSelected(selection: ContactsSelection, rowId: string): boolean {
  return selection.isAllTotalSelected
    ? !selection.excludedIds.has(rowId)
    : selection.selectedIds.has(rowId);
}

/** Selects or clears one row, or with Shift every row from the last click to this one. */
export function toggleRow(
  selection: ContactsSelection,
  { id, index, rowIds, shiftKey = false, totalCount }: ToggleOptions,
): ContactsSelection {
  const currentIndex = index ?? rowIds.indexOf(id);
  const lastIndex = currentIndex >= 0 ? currentIndex : selection.lastIndex;

  if (selection.isAllTotalSelected) {
    const excludedIds = withToggled(selection.excludedIds, id);
    return excludedIds.size >= totalCount
      ? EMPTY_SELECTION
      : { ...selection, excludedIds, lastIndex };
  }

  if (!shiftKey || selection.lastIndex === null || currentIndex < 0) {
    return { ...selection, lastIndex, selectedIds: withToggled(selection.selectedIds, id) };
  }

  const shouldSelect = !selection.selectedIds.has(id);
  const start = Math.min(selection.lastIndex, currentIndex);
  const end = Math.max(selection.lastIndex, currentIndex);
  const selectedIds = new Set(selection.selectedIds);
  for (const rowId of rowIds.slice(start, end + 1)) {
    if (shouldSelect) {
      selectedIds.add(rowId);
    } else {
      selectedIds.delete(rowId);
    }
  }
  return { ...selection, lastIndex, selectedIds };
}

/** Selects every loaded row, or clears the selection when they are all selected. */
export function toggleAllRows(selection: ContactsSelection, rowIds: string[]): ContactsSelection {
  const isEveryRowSelected =
    rowIds.length > 0 && rowIds.every((rowId) => isRowSelected(selection, rowId));
  return selection.isAllTotalSelected || isEveryRowSelected
    ? EMPTY_SELECTION
    : { ...EMPTY_SELECTION, selectedIds: new Set(rowIds) };
}

/**
 * The people behind the selected rows, each one once and in the order of selection. A person who was
 * selected before a search has no row now, and their row id is their person id.
 */
export function personIdsForRows(contacts: Contact[], rowIds: Iterable<string>): string[] {
  const personIdByRowId = new Map(contacts.map((contact) => [contactRowId(contact), contact.id]));
  const personIds = new Set<string>();
  for (const rowId of rowIds) {
    personIds.add(personIdByRowId.get(rowId) ?? rowId);
  }
  return [...personIds];
}
