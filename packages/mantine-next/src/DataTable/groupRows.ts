export interface RowGroup<TRow> {
  /** Heading above the rows. Without one the rows have no heading. */
  label: string | null;
  rows: { index: number; row: TRow }[];
}

/** Splits sorted rows where the heading changes. It never reorders them. */
export function groupRows<TRow>(
  rows: TRow[],
  getGroupLabel?: (row: TRow) => string | null | undefined,
): RowGroup<TRow>[] {
  const groups: RowGroup<TRow>[] = [];
  for (const [index, row] of rows.entries()) {
    const label = getGroupLabel?.(row) ?? null;
    const current = groups.at(-1);
    if (current && current.label === label) {
      current.rows.push({ index, row });
    } else {
      groups.push({ label, rows: [{ index, row }] });
    }
  }
  return groups;
}
