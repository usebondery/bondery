"use client";

import { UnstyledButton } from "@mantine/core";
import type { ReactElement } from "react";
import type { PhoneListOptions } from "#DataTable/types.js";

interface PhoneListSummaryProps {
  countLabel: string;
  isSelecting: boolean;
  labels: PhoneListOptions<unknown>["labels"];
  onDone: () => void;
  onStartSelecting: () => void;
  /** Select all, or clear when every item is selected. Null when there are no items. */
  selectionCommand: { label: string; onClick: () => void } | null;
  showSelect: boolean;
}

/** The line above the rows. It is always there, so a filter or a selection never moves the list. */
export function PhoneListSummary({
  countLabel,
  isSelecting,
  labels,
  onDone,
  onStartSelecting,
  selectionCommand,
  showSelect,
}: PhoneListSummaryProps): ReactElement {
  const start =
    isSelecting && selectionCommand ? (
      <UnstyledButton className="phoneListCommand" onClick={selectionCommand.onClick}>
        {selectionCommand.label}
      </UnstyledButton>
    ) : (
      <span>{countLabel}</span>
    );

  return (
    <div className="phoneListSummary">
      {start}
      {isSelecting || showSelect ? (
        <UnstyledButton
          className="phoneListCommand"
          onClick={isSelecting ? onDone : onStartSelecting}
        >
          {isSelecting ? labels.done : labels.select}
        </UnstyledButton>
      ) : null}
    </div>
  );
}
