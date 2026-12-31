"use client";

import { Center, Menu, UnstyledButton } from "@mantine/core";
import { IconPhoto, IconUpload } from "@tabler/icons-react";
import { type DragEvent, type ReactElement, type ReactNode, useState } from "react";
import { PhoneActionSheet } from "#PhoneActionBar/PhoneActionSheet.js";
import { ActionMenuGroups, type ListRowAction } from "#RowActionsMenu/ActionMenuGroups.js";
import { PHONE_MEDIA_QUERY } from "#utils/phoneMediaQuery.js";

const isFileDrag = (event: DragEvent) => event.dataTransfer.types.includes("Files");

/** Covers the photo while the user drags a file over it. */
function DropOverlay() {
  return (
    <span className="photoButtonOverlay">
      <svg aria-hidden="true" className="photoButtonRing" viewBox="0 0 100 100">
        <circle cx="50" cy="50" pathLength={96} r="48" />
      </svg>
      <IconUpload aria-hidden size={32} />
    </span>
  );
}

export interface PhotoButtonProps {
  /** What the user can do with the photo. One list per group. */
  actionGroups: ListRowAction[][];
  /** The avatar. */
  children: ReactNode;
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
 * An avatar that the user can change. A click opens the actions: a menu on desktop, a sheet below
 * `sm`. Without a photo it starts the upload. A file can also be dropped on it.
 */
export function PhotoButton({
  actionGroups,
  children,
  hasPhoto,
  label,
  onFileDrop,
  onUpload,
  sheetPreview,
  sheetTitle,
}: PhotoButtonProps): ReactElement {
  const [menuOpened, setMenuOpened] = useState(false);
  const [sheetOpened, setSheetOpened] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);

  const handleMenuChange = (opened: boolean) => {
    if (opened && window.matchMedia(PHONE_MEDIA_QUERY).matches) {
      setSheetOpened(true);
      return;
    }
    setMenuOpened(opened);
  };

  const handleDragOver = (event: DragEvent) => {
    if (isFileDrag(event)) {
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
    if (!isFileDrag(event)) {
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
      onClick={hasPhoto ? undefined : onUpload}
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      {children}
      {isDragOver ? <DropOverlay /> : null}
    </UnstyledButton>
  );

  if (!hasPhoto) {
    return button;
  }

  return (
    <>
      <Menu onChange={handleMenuChange} opened={menuOpened} position="bottom-start" shadow="md">
        <Menu.Target>{button}</Menu.Target>
        <Menu.Dropdown>
          <ActionMenuGroups actionGroups={actionGroups} />
        </Menu.Dropdown>
      </Menu>
      <PhoneActionSheet
        actionGroups={actionGroups}
        header={<Center>{sheetPreview}</Center>}
        icon={<IconPhoto size={20} stroke={1.5} />}
        onAction={(action) => action.onClick()}
        onClose={() => setSheetOpened(false)}
        opened={sheetOpened}
        title={sheetTitle}
      />
    </>
  );
}
