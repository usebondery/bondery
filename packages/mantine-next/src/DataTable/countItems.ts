interface CountItemsOptions<TRow> {
  data: TRow[];
  getCountId?: (row: TRow) => string;
  getRowId: (row: TRow) => string;
  rowIds: Iterable<string>;
}

/** Number of items behind some rows. A selected row that a search has hidden counts by its row id. */
export function countItems<TRow>({
  data,
  getCountId,
  getRowId,
  rowIds,
}: CountItemsOptions<TRow>): number {
  if (!getCountId) {
    return new Set(rowIds).size;
  }
  const countIdByRowId = new Map(data.map((row) => [getRowId(row), getCountId(row)]));
  return new Set([...rowIds].map((rowId) => countIdByRowId.get(rowId) ?? rowId)).size;
}
