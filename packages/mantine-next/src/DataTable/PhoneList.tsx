"use client";

import { IconCheck } from "@tabler/icons-react";
import {
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactElement,
  useEffect,
  useState,
} from "react";
import { groupRows } from "#DataTable/groupRows.js";
import { createLongPress } from "#DataTable/longPress.js";
import type { PhoneListOptions } from "#DataTable/types.js";
import Link, { hrefAssert } from "#nextjs/nextLink.js";

interface PhoneListRowProps<TRow> {
  isSelectable: boolean;
  isSelected: boolean;
  isSelecting: boolean;
  onHold: () => void;
  onToggle: () => void;
  options: PhoneListOptions<TRow>;
  row: TRow;
}

/**
 * One link for the whole row. While people are being selected it acts as a checkbox. It stays the
 * same element, because a press that starts on a link must also end on it.
 */
function PhoneListRow<TRow>({
  isSelectable,
  isSelected,
  isSelecting,
  onHold,
  onToggle,
  options,
  row,
}: PhoneListRowProps<TRow>): ReactElement {
  const [longPress] = useState(createLongPress);
  useEffect(() => longPress.cancel, [longPress]);

  const detail = options.getDetail?.(row);
  const end = options.getEnd?.(row);

  const handlePointerDown = (event: PointerEvent) => {
    if (isSelectable && event.isPrimary && event.button === 0) {
      longPress.start({
        isTouch: event.pointerType !== "mouse",
        onHold,
        x: event.clientX,
        y: event.clientY,
      });
    }
  };

  const handleClick = (event: MouseEvent) => {
    // A click from the keyboard has no `detail`, so it is never the end of a hold.
    const endsHold = longPress.consumeClick() && event.detail > 0;
    if (endsHold) {
      event.preventDefault();
      return;
    }
    if (isSelecting) {
      event.preventDefault();
      if (isSelectable) {
        onToggle();
      }
    }
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (isSelecting && event.key === " ") {
      event.preventDefault();
      if (isSelectable) {
        onToggle();
      }
    }
  };

  const checkboxProps = isSelecting
    ? ({ "aria-checked": isSelected, "aria-disabled": !isSelectable, role: "checkbox" } as const)
    : undefined;

  return (
    <Link
      {...checkboxProps}
      className="phoneListRow"
      data-selected={isSelected || undefined}
      draggable={false}
      href={hrefAssert(options.getHref(row))}
      onClick={handleClick}
      onContextMenu={(event) => {
        if (longPress.claimContextMenu()) {
          event.preventDefault();
        }
      }}
      onKeyDown={handleKeyDown}
      onPointerCancel={longPress.cancel}
      onPointerDown={handlePointerDown}
      onPointerLeave={longPress.cancel}
      onPointerMove={(event) => longPress.move(event.clientX, event.clientY)}
      onPointerUp={longPress.cancel}
    >
      <span className="phoneListPicture">
        <span className="phoneListAvatar">{options.renderAvatar(row)}</span>
        <span aria-hidden className="phoneListCheck">
          <IconCheck size={24} stroke={3} />
        </span>
      </span>
      <span className="phoneListText">
        <span className="phoneListTitle">{options.getTitle(row)}</span>
        {detail ? <span className="phoneListDetail">{detail}</span> : null}
      </span>
      {end ? <span className="phoneListEnd">{end}</span> : null}
    </Link>
  );
}

interface PhoneListProps<TRow> {
  data: TRow[];
  getRowId: (row: TRow) => string;
  isRowSelectable: (rowId: string) => boolean;
  isRowSelected: (rowId: string) => boolean;
  isSelecting: boolean;
  onStartSelecting: () => void;
  onToggleRow: (row: TRow, rowIndex: number) => void;
  options: PhoneListOptions<TRow>;
}

/** The rows of a `DataTable` on a phone: one tap opens a row, press and hold selects it. */
export function PhoneList<TRow>({
  data,
  getRowId,
  isRowSelectable,
  isRowSelected,
  isSelecting,
  onStartSelecting,
  onToggleRow,
  options,
}: PhoneListProps<TRow>): ReactElement {
  return (
    <div className="phoneList">
      {groupRows(data, options.getGroupLabel).map((group) => {
        const [first] = group.rows;
        return (
          <section key={first ? getRowId(first.row) : "empty"}>
            {group.label ? (
              <h2 className="phoneListHeading">
                <span>{group.label}</span>
              </h2>
            ) : null}
            <ul className="phoneListRows">
              {group.rows.map(({ index, row }) => {
                const rowId = getRowId(row);
                const toggle = () => onToggleRow(row, index);
                return (
                  <li key={rowId}>
                    <PhoneListRow
                      isSelectable={isRowSelectable(rowId)}
                      isSelected={isRowSelected(rowId)}
                      isSelecting={isSelecting}
                      onHold={() => {
                        onStartSelecting();
                        toggle();
                      }}
                      onToggle={toggle}
                      options={options}
                      row={row}
                    />
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
