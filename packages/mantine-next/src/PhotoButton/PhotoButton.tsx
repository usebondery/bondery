"use client";

import { Center, UnstyledButton } from "@mantine/core";
import { IconCamera, IconPhoto, IconUpload } from "@tabler/icons-react";
import { type DragEvent, type ReactElement, type ReactNode, useState } from "react";
import type { ListRowAction } from "#RowActionsMenu/ActionMenuGroups.js";
import { AdaptiveActionMenu } from "#RowActionsMenu/AdaptiveActionMenu.js";

const isFileDrag = (event: DragEvent) => event.dataTransfer.types.includes("Files");

/** Says that the photo can change. With a mouse it shows on hover, on a touch screen always. */
function CameraBadge() {
  return (
    <span aria-hidden className="photoButtonBadge">
      <IconCamera size="60%" stroke={1.75} />
    </span>
  );
}

/** Covers the photo while the user drags a file over it. Always mounted, so it can fade both ways. */
function DropOverlay() {
  return (
    <span aria-hidden className="photoButtonOverlay">
      <svg aria-hidden className="photoButtonRing" viewBox="0 0 100 100">
        <circle cx="50" cy="50" pathLength={96} r="48" />
      </svg>
      <IconUpload size={32} />
    </span>
  );
}

export interface PhotoButtonProps {
  /** What the user can do with the photo. One list per group. */
  actionGroups: ListRowAction[][];
  /** The avatar. */
  children: ReactNode;
  disabled?: boolean;
  hasPhoto: boolean;
  /** Accessible name. Include the name of the person. */
  label: string;
  onFileDrop: (file: File) => void;
  /** Runs on a click when there is no photo, because upload is then the only action. */
  onUpload: () => void;
  /** Large photo at the top of the sheet. */
  sheetPreview: ReactNode;
  sheetTitle: string;
}

/**
 * An avatar that the user can change, with a camera at the bottom right. A click on either opens the
 * actions: a menu on desktop, a sheet below `sm`. Without a photo it starts the upload. A file can
 * also be dropped on it.
 */
export function PhotoButton({
  actionGroups,
  children,
  disabled = false,
  hasPhoto,
  label,
  onFileDrop,
  onUpload,
  sheetPreview,
  sheetTitle,
}: PhotoButtonProps): ReactElement {
  const [isDragOver, setIsDragOver] = useState(false);

  const handleDragOver = (event: DragEvent) => {
    if (!disabled && isFileDrag(event)) {
      event.preventDefault();
      setIsDragOver(true);
    }
  };

  const handleDragLeave = (event: DragEvent<HTMLElement>) => {
    // Moving over a child also fires this event.
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setIsDragOver(false);
    }
  };

  const handleDrop = (event: DragEvent) => {
    if (disabled || !isFileDrag(event)) {
      return;
    }
    event.preventDefault();
    setIsDragOver(false);
    const [file] = event.dataTransfer.files;
    if (file) {
      onFileDrop(file);
    }
  };

  const button = (
    <UnstyledButton
      aria-label={label}
      className="photoButton"
      data-drag-over={isDragOver || undefined}
      disabled={disabled}
      onClick={hasPhoto ? undefined : onUpload}
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      {children}
      <CameraBadge />
      <DropOverlay />
    </UnstyledButton>
  );

  if (!hasPhoto) {
    return button;
  }

  return (
    <AdaptiveActionMenu
      actionGroups={actionGroups}
      sheetHeader={<Center>{sheetPreview}</Center>}
      sheetIcon={<IconPhoto size={20} stroke={1.5} />}
      sheetTitle={sheetTitle}
    >
      {button}
    </AdaptiveActionMenu>
  );
}
