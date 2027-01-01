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
  const showsCommand = isSelecting && selectionCommand !== null;

  return (
    <div className="phoneListSummary">
      <span className="phoneListSwap">
        <span inert={showsCommand}>{countLabel}</span>
        {selectionCommand ? (
          <UnstyledButton
            className="phoneListCommand"
            inert={!showsCommand}
            onClick={selectionCommand.onClick}
          >
            {selectionCommand.label}
          </UnstyledButton>
        ) : null}
      </span>
      {isSelecting || showSelect ? (
        <UnstyledButton
          className="phoneListCommand"
          onClick={isSelecting ? onDone : onStartSelecting}
        >
          <span className="phoneListSwap">
            <span inert={isSelecting}>{labels.select}</span>
            <span inert={!isSelecting}>{labels.done}</span>
          </span>
        </UnstyledButton>
      ) : null}
    </div>
  );
}
