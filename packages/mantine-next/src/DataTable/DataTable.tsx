// biome-ignore-all lint/nursery/useReactCompiler: shift-select and selection refs must stay in sync during render
"use client";

import {
  ActionIconGroup,
  Anchor,
  Box,
  Checkbox,
  Group,
  Stack,
  Table,
  TableTbody,
  TableTd,
  TableTh,
  TableThead,
  TableTr,
  Text,
  Tooltip,
  VisuallyHidden,
} from "@mantine/core";
import { IconChecks } from "@tabler/icons-react";
import { type CSSProperties, type ReactElement, useRef, useState } from "react";
import { ActionIconButton } from "#ActionIconButton/ActionIconButton.js";
import { ColumnVisibilityMenu } from "#DataTable/ColumnVisibilityMenu.js";
import { countItems } from "#DataTable/countItems.js";
import { DataTableRow } from "#DataTable/DataTableRow.js";
import { PhoneList } from "#DataTable/PhoneList.js";
import { PhoneListSummary } from "#DataTable/PhoneListSummary.js";
import { SearchInput, type SearchInputHandle } from "#DataTable/SearchInput.js";
import { SortMenu } from "#DataTable/SortMenu.js";
import type { BulkAction, DataTableProps } from "#DataTable/types.js";
import { useElementHeight } from "#DataTable/useElementHeight.js";
import { PhoneActionBar } from "#PhoneActionBar/PhoneActionBar.js";
import { useIsPhone } from "#utils/useIsPhone.js";

/**
 * Generic data table component with search, sort, column visibility,
 * selection, row actions, bulk actions, and pagination.
 */
/** Checkbox icon that renders IconChecks (used when all items across all pages are selected) */
function AllCheckedIcon({ className }: { indeterminate: boolean | undefined; className: string }) {
  return <IconChecks className={className} size={18} />;
}

/**
 * One action on the selected rows: an icon with its name in a tooltip, and why it is off.
 * `data-disabled` and not `disabled`, because a disabled button opens no tooltip and takes no focus.
 */
function BulkActionButton({ action, onRun }: { action: BulkAction; onRun: () => void }) {
  const isDisabled = Boolean(action.disabled);
  const disabledReason = isDisabled ? action.disabledTooltip : undefined;
  return (
    <Tooltip
      events={{ focus: true, hover: true, touch: true }}
      label={
        <>
          {action.label}
          {disabledReason ? <Text size="xs">{disabledReason}</Text> : null}
        </>
      }
    >
      <ActionIconButton
        aria-disabled={isDisabled}
        aria-label={action.label}
        c={isDisabled ? undefined : action.color}
        className="no-scale"
        data-disabled={isDisabled ? true : undefined}
        icon={action.icon}
        loading={action.loading}
        onClick={isDisabled ? undefined : onRun}
        size={36}
        variant={action.variant ?? "default"}
      />
    </Tooltip>
  );
}

export type { DataTableProps } from "#DataTable/types.js";

export function DataTable<TRow, TSortKey extends string = string>({
  data,
  columns,
  getRowId,
  getCountId,
  selectedIds,
  onSelectionChange,
  onSelectAll,
  onSelectOne,
  allSelected: allSelectedOverride,
  someSelected: someSelectedOverride,
  showSelectAll = true,
  nonSelectableIds,
  nonSelectableTooltip,
  getRowSelectionAriaLabel,
  searchValue,
  onSearchChange,
  searchLoading,
  sortOptions,
  currentSort,
  onSortChange,
  onColumnsChange,
  rowActions,
  bulkActions,
  totalCount,
  onSelectAllTotal,
  onClearSelection,
  phoneList,
  allTotalSelected,
  excludedIds,
  showHeader = true,
  stickyHeaderOffset = 0,
  labels,
  headerContent,
  toolbarExtra,
  isSortActive = false,
  className,
}: DataTableProps<TRow, TSortKey>): ReactElement {
  const [openedMenuRowId, setOpenedMenuRowId] = useState<string | null>(null);
  const lastSelectedIndexRef = useRef<number | null>(null);
  const searchInputRef = useRef<SearchInputHandle | null>(null);
  const [isPhoneSelecting, setIsPhoneSelecting] = useState(false);
  const [stickyHeaderRef, stickyHeaderHeight] = useElementHeight();
  // Null until the page has hydrated. Both layouts are in the HTML until then and CSS shows the
  // right one, so the first paint is correct. After that only the visible layout stays mounted.
  const isPhone = useIsPhone();
  const showsTable = isPhone !== true;
  const showsPhoneList = isPhone !== false;

  // Keep mutable refs so row handlers always read the latest selection state.
  // This prevents memoised DataTableRow components from holding stale closures after each
  // selection change (bug: clicking row B would apply state from before row A was selected).
  const onSelectOneRef = useRef(onSelectOne);
  onSelectOneRef.current = onSelectOne;
  const onSelectAllRef = useRef(onSelectAll);
  onSelectAllRef.current = onSelectAll;
  const onSelectionChangeRef = useRef(onSelectionChange);
  onSelectionChangeRef.current = onSelectionChange;
  const selectedIdsRef = useRef(selectedIds);
  selectedIdsRef.current = selectedIds;
  const nonSelectableIdsRef = useRef(nonSelectableIds);
  nonSelectableIdsRef.current = nonSelectableIds;
  const dataRef = useRef(data);
  dataRef.current = data;

  const handleMenuOpen = (menuRowId: string) => {
    setOpenedMenuRowId(menuRowId);
  };

  const handleMenuClose = () => {
    setOpenedMenuRowId(null);
  };
  const showSelection =
    selectedIds !== undefined &&
    (onSelectionChange !== undefined || onSelectAll !== undefined || onSelectOne !== undefined);
  const showRowActions = rowActions && rowActions.length > 0;
  const visibleColumns = columns.filter((col) => col.visible);

  // --- Selection helpers ---
  const selectableData = data.filter((row) => !nonSelectableIds?.has(getRowId(row)));
  const computedAllSelected =
    selectableData.length > 0 && selectableData.every((row) => selectedIds?.has(getRowId(row)));
  const computedSomeSelected =
    !computedAllSelected && selectableData.some((row) => selectedIds?.has(getRowId(row)));
  const allSelected = allSelectedOverride ?? computedAllSelected;
  const someSelected = someSelectedOverride ?? computedSomeSelected;

  // Stable select-all handler — reads latest values through refs so it can be
  // memoised without causing unnecessary row re-renders.
  const selectableDataRef = useRef(selectableData);
  selectableDataRef.current = selectableData;
  const allSelectedRef = useRef(allSelected);
  allSelectedRef.current = allSelected;

  const handleSelectAll = () => {
    if (onSelectAllRef.current) {
      onSelectAllRef.current();
      return;
    }
    if (!onSelectionChangeRef.current) {
      return;
    }
    const newSelectedIds = new Set(selectedIdsRef.current);
    if (allSelectedRef.current) {
      for (const row of selectableDataRef.current) {
        newSelectedIds.delete(getRowId(row));
      }
    } else {
      for (const row of selectableDataRef.current) {
        newSelectedIds.add(getRowId(row));
      }
    }
    onSelectionChangeRef.current(newSelectedIds);
  }; // Stable per-row handler — reads latest state/callbacks through refs.
  const handleSelectOne = (row: TRow, rowIndex: number, options?: { shiftKey?: boolean }) => {
    const rowId = getRowId(row);

    if (onSelectOneRef.current) {
      onSelectOneRef.current(rowId, {
        index: rowIndex,
        shiftKey: options?.shiftKey,
      });
      lastSelectedIndexRef.current = rowIndex;
      return;
    }

    if (!onSelectionChangeRef.current || !selectedIdsRef.current) {
      return;
    }
    const newSelectedIds = new Set(selectedIdsRef.current);

    if (options?.shiftKey && lastSelectedIndexRef.current !== null) {
      const start = Math.min(lastSelectedIndexRef.current, rowIndex);
      const end = Math.max(lastSelectedIndexRef.current, rowIndex);
      for (let i = start; i <= end; i += 1) {
        const rangeRow = dataRef.current[i];
        if (rangeRow === undefined) {
          continue;
        }
        const rangeRowId = getRowId(rangeRow);
        if (!nonSelectableIdsRef.current?.has(rangeRowId)) {
          newSelectedIds.add(rangeRowId);
        }
      }
    } else if (newSelectedIds.has(rowId)) {
      newSelectedIds.delete(rowId);
    } else {
      newSelectedIds.add(rowId);
    }

    lastSelectedIndexRef.current = rowIndex;
    onSelectionChangeRef.current(newSelectedIds);
  };

  // --- Bulk actions bar ---
  // The effective selected count accounts for filter-mode where allTotalSelected=true
  // and excludedIds tracks deselections, so selectedIds might not hold every ID.
  const effectiveSelectedCount = allTotalSelected
    ? (totalCount ?? 0) - (excludedIds?.size ?? 0)
    : countItems({ data, getCountId, getRowId, rowIds: selectedIds ?? [] });

  const showSelectAllTotal =
    onSelectAllTotal &&
    totalCount !== undefined &&
    (effectiveSelectedCount > 0 || (selectedIds !== undefined && selectedIds.size > 0)) &&
    totalCount > data.length;

  const resolveValue2 = () => {
    if (showSelectAllTotal) {
      if (allTotalSelected) {
        return (
          <Anchor component="span" onClick={handleSelectAll} size="sm">
            {labels.clearAllTotalTemplate?.replace("{count}", String(totalCount)) ??
              `Clear selection (${totalCount})`}
          </Anchor>
        );
      }
      return (
        <Anchor component="span" onClick={onSelectAllTotal} size="sm">
          {labels.selectAllTotalTemplate?.replace("{count}", String(totalCount)) ??
            `Select all ${totalCount}`}
        </Anchor>
      );
    }
    return null;
  };
  // `data` holds only the pages loaded so far. A caller that has every row passes no total.
  const itemCount =
    totalCount ?? countItems({ data, getCountId, getRowId, rowIds: data.map(getRowId) });
  const formatTotal = () => labels.formatTotalCount?.(itemCount) ?? `${itemCount} total items`;
  const resolveValue = () => {
    if (effectiveSelectedCount > 0) {
      if (effectiveSelectedCount === 1 && labels.selectedSingularCountTemplate) {
        return labels.selectedSingularCountTemplate;
      }
      return (
        labels.selectedCountTemplate?.replace("{count}", String(effectiveSelectedCount)) ??
        `${effectiveSelectedCount} selected`
      );
    }
    return formatTotal();
  };
  const hasBulkActions = Boolean(bulkActions && bulkActions.length > 0);
  const bulkActionsContent = showSelection ? (
    <Group align="center" className="min-h-9" justify="space-between" visibleFrom="sm">
      <Stack gap={2}>
        <Text c="dimmed" size="sm">
          {resolveValue()}
        </Text>
        {resolveValue2()}
      </Stack>

      {effectiveSelectedCount > 0 && bulkActions && bulkActions.length > 0 ? (
        <ActionIconGroup className="dataTableBulkActions">
          {bulkActions.map((action) => (
            <BulkActionButton
              action={action}
              key={action.key}
              onRun={() => action.onClick(selectedIds)}
            />
          ))}
        </ActionIconGroup>
      ) : null}
    </Group>
  ) : null;

  // --- Phone list ---
  const isRowSelected = (rowId: string) =>
    allTotalSelected ? !(excludedIds?.has(rowId) ?? false) : (selectedIds?.has(rowId) ?? false);
  const isEveryItemSelected = allTotalSelected
    ? (excludedIds?.size ?? 0) === 0
    : allSelected && data.length >= itemCount;

  const resolvePhoneSelectionCommand = () => {
    if (itemCount === 0) {
      return null;
    }
    if (isEveryItemSelected) {
      return {
        label:
          labels.clearAllTotalTemplate?.replace("{count}", String(itemCount)) ??
          `Clear selection (${itemCount})`,
        onClick: () => onClearSelection?.(),
      };
    }
    const needsTotal = Boolean(allTotalSelected) || itemCount > data.length;
    return {
      label:
        labels.selectAllTotalTemplate?.replace("{count}", String(itemCount)) ??
        `Select all ${itemCount}`,
      onClick: needsTotal && onSelectAllTotal ? onSelectAllTotal : handleSelectAll,
    };
  };

  const phoneSummaryContent =
    showsPhoneList && showSelection ? (
      <Box hiddenFrom="sm">
        <PhoneListSummary
          countLabel={formatTotal()}
          isSelecting={isPhoneSelecting}
          labels={phoneList.labels}
          onDone={() => {
            setIsPhoneSelecting(false);
            onClearSelection?.();
          }}
          onStartSelecting={() => setIsPhoneSelecting(true)}
          selectionCommand={resolvePhoneSelectionCommand()}
          showSelect={data.length > 0}
        />
      </Box>
    ) : null;

  const resolvePhoneRows = () => {
    if (data.length === 0) {
      return (
        phoneList.renderEmptyState?.({ clearSearch: () => searchInputRef.current?.clear() }) ?? (
          <Text c="dimmed" ta="center">
            {labels.emptyStateMessage}
          </Text>
        )
      );
    }
    return (
      <PhoneList
        data={data}
        getRowId={getRowId}
        isRowSelectable={(rowId) => showSelection && !nonSelectableIds?.has(rowId)}
        isRowSelected={isRowSelected}
        isSelecting={isPhoneSelecting}
        onStartSelecting={() => setIsPhoneSelecting(true)}
        onToggleRow={handleSelectOne}
        options={phoneList}
      />
    );
  };
  // The letter of a section stays below the toolbar. The toolbar height depends on the font size
  // and on the page, so it is measured.
  const headingOffset =
    stickyHeaderOffset + (showHeader && stickyHeaderHeight !== null ? stickyHeaderHeight : 0);
  const phoneListStyle = {
    "--phone-list-heading-top": `${headingOffset}px`,
  } as CSSProperties;

  // --- Header controls ---
  const hasHeaderControls =
    onSearchChange !== undefined ||
    (toolbarExtra !== null && toolbarExtra !== undefined) ||
    onColumnsChange !== undefined ||
    (sortOptions && currentSort && onSortChange);

  const headerControlsContent = hasHeaderControls ? (
    <Group className="phoneToolbar phoneListToolbar">
      {onSearchChange !== undefined ? (
        <SearchInput
          initialValue={searchValue ?? ""}
          loading={searchLoading}
          onChange={onSearchChange}
          placeholder={labels.searchPlaceholder}
          ref={searchInputRef}
        />
      ) : null}
      {toolbarExtra}
      {onColumnsChange !== undefined && showsTable ? (
        <Box visibleFrom="sm">
          <ColumnVisibilityMenu
            columns={columns}
            labels={labels.columnVisibility}
            onColumnsChange={onColumnsChange}
          />
        </Box>
      ) : null}
      {sortOptions && currentSort !== undefined && onSortChange ? (
        <SortMenu
          currentSort={currentSort}
          isActive={isSortActive}
          labels={labels.sort}
          onSortChange={onSortChange}
          sortOptions={sortOptions}
        />
      ) : null}
    </Group>
  ) : null;

  // --- Column span calculation ---
  const totalColSpan = visibleColumns.length + (showSelection ? 1 : 0) + (showRowActions ? 1 : 0);

  const resolveValue3 = () => {
    if (showSelection && showSelectAll) {
      return (
        <TableTh style={{ width: 40 }}>
          <Checkbox
            aria-label="Select all rows"
            checked={allSelected || Boolean(allTotalSelected)}
            icon={allTotalSelected ? AllCheckedIcon : undefined}
            indeterminate={someSelected && !allTotalSelected}
            onChange={handleSelectAll}
          />
        </TableTh>
      );
    }
    if (showSelection) {
      return <TableTh style={{ width: 40 }} />;
    }
    return null;
  };
  return (
    <>
      {showHeader ? (
        <Stack
          gap="md"
          py="md"
          ref={stickyHeaderRef}
          style={{
            backgroundColor: "var(--mantine-color-body)",
            position: "sticky",
            top: stickyHeaderOffset,
            zIndex: 20,
          }}
        >
          {headerControlsContent}
          {headerContent}
          {bulkActionsContent}
          {phoneSummaryContent}
        </Stack>
      ) : (
        <>
          {bulkActionsContent}
          {phoneSummaryContent}
        </>
      )}

      {showsPhoneList ? (
        <Box hiddenFrom="sm" style={phoneListStyle}>
          {resolvePhoneRows()}
        </Box>
      ) : null}

      {showsTable ? (
        <Box style={{ overflowX: "auto" }} visibleFrom="sm">
          <Table className={className} highlightOnHover striped>
            <TableThead>
              <TableTr>
                {resolveValue3()}

                {visibleColumns.map((col) => (
                  <TableTh className={col.minWidthClass} key={col.key}>
                    {!col.hideHeader &&
                      (col.icon ? (
                        <Group gap="xxs" style={{ width: "fit-content" }} wrap="nowrap">
                          {col.icon}
                          <Text fw={500} size="sm">
                            {col.label}
                          </Text>
                        </Group>
                      ) : (
                        <Text fw={500} size="sm">
                          {col.label}
                        </Text>
                      ))}
                  </TableTh>
                ))}

                {showRowActions ? (
                  <TableTh style={{ width: 48 }}>
                    <VisuallyHidden>{labels.actionsAriaLabel ?? "Actions"}</VisuallyHidden>
                  </TableTh>
                ) : null}
              </TableTr>
            </TableThead>

            <TableTbody>
              {data.length === 0 ? (
                <TableTr>
                  <TableTd colSpan={totalColSpan}>
                    <Text c="dimmed" ta="center">
                      {labels.emptyStateMessage}
                    </Text>
                  </TableTd>
                </TableTr>
              ) : (
                data.map((row, rowIndex) => {
                  const rowId = getRowId(row);
                  return (
                    <DataTableRow
                      actionsLabel={labels.actionsAriaLabel ?? "Actions"}
                      isMenuOpen={openedMenuRowId === rowId}
                      isNonSelectable={nonSelectableIds?.has(rowId) ?? false}
                      isSelected={isRowSelected(rowId)}
                      key={rowId}
                      nonSelectableTooltip={nonSelectableTooltip}
                      onMenuClose={handleMenuClose}
                      onMenuOpen={handleMenuOpen}
                      onSelectOne={handleSelectOne}
                      row={row}
                      rowActions={rowActions}
                      rowId={rowId}
                      rowIndex={rowIndex}
                      rowSelectionAriaLabel={getRowSelectionAriaLabel?.(row) ?? "Select row"}
                      showRowActions={Boolean(showRowActions)}
                      showSelection={showSelection}
                      visibleColumns={visibleColumns}
                    />
                  );
                })
              )}
            </TableTbody>
          </Table>
        </Box>
      ) : null}

      {showSelection && selectedIds && bulkActions && hasBulkActions ? (
        <PhoneActionBar
          actions={bulkActions}
          label={resolveValue()}
          moreActionsLabel={labels.moreActionsAriaLabel ?? "More actions"}
          onAction={(action) => action.onClick(selectedIds)}
          opened={effectiveSelectedCount > 0}
          selectedCount={effectiveSelectedCount}
          sheetIcon={<IconChecks size={24} />}
        />
      ) : null}
    </>
  );
}
