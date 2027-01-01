"use client";

import { useState } from "react";
import {
  EMPTY_SELECTION,
  isRowSelected,
  toggleAllRows,
  toggleRow,
} from "../utils/contactsSelection";

interface UseContactsSelectionParams {
  /** Loaded rows, in the order that the table shows them. */
  rowIds: string[];
  /** Number of matches, loaded or not. */
  totalCount: number;
}

/** Selection of a people table: one row, a range with Shift, all loaded rows, or every match. */
export function useContactsSelection({ rowIds, totalCount }: UseContactsSelectionParams) {
  const [selection, setSelection] = useState(EMPTY_SELECTION);

  const allSelected = rowIds.length > 0 && rowIds.every((rowId) => isRowSelected(selection, rowId));
  const hasSelection = selection.isAllTotalSelected || selection.selectedIds.size > 0;

  return {
    allSelected,
    clearSelection: () => setSelection(EMPTY_SELECTION),
    excludedIds: selection.excludedIds,
    handleSelectAll: () => setSelection((current) => toggleAllRows(current, rowIds)),
    handleSelectAllTotal: () => setSelection({ ...EMPTY_SELECTION, isAllTotalSelected: true }),
    handleSelectOne: (id: string, options?: { index?: number; shiftKey?: boolean }) =>
      setSelection((current) => toggleRow(current, { ...options, id, rowIds, totalCount })),
    isAllTotalSelected: selection.isAllTotalSelected,
    selectedIds: selection.selectedIds,
    someSelected: hasSelection && !allSelected,
  };
}
