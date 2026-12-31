"use client";

import { Box, Menu } from "@mantine/core";
import { type ReactElement, type ReactNode, useState } from "react";
import { DotsMenuButton } from "#DotsMenuButton/DotsMenuButton.js";
import { PhoneActionSheet } from "#PhoneActionBar/PhoneActionSheet.js";
import { ActionMenuGroups, type ListRowAction } from "#RowActionsMenu/ActionMenuGroups.js";

export interface RowActionsMenuProps {
  /** One list per group. A line separates the groups in the menu, and a sheet gives each a card. */
  actionGroups: ListRowAction[][];
  /** Accessible name of the three-dot button. Include the name of the row. */
  label: string;
  sheetIcon: ReactNode;
  /** Name of the row. Title of the sheet on a phone. */
  title: string;
}

/** Three-dot button of a list row: a menu on desktop, a sheet below `sm`. */
export function RowActionsMenu({
  actionGroups,
  label,
  sheetIcon,
  title,
}: RowActionsMenuProps): ReactElement {
  const [menuOpened, setMenuOpened] = useState(false);
  const [sheetOpened, setSheetOpened] = useState(false);

  return (
    <>
      <Box style={{ flexShrink: 0 }} visibleFrom="sm">
        <Menu onChange={setMenuOpened} opened={menuOpened} position="bottom-end" shadow="md">
          <Menu.Target>
            <DotsMenuButton aria-label={label} opened={menuOpened} size="lg" variant="subtle" />
          </Menu.Target>
          <Menu.Dropdown>
            <ActionMenuGroups actionGroups={actionGroups} />
          </Menu.Dropdown>
        </Menu>
      </Box>
      <Box hiddenFrom="sm" style={{ flexShrink: 0 }}>
        <DotsMenuButton
          aria-haspopup="dialog"
          aria-label={label}
          onClick={() => setSheetOpened(true)}
          opened={sheetOpened}
          size={44}
          variant="subtle"
        />
      </Box>
      <PhoneActionSheet
        actionGroups={actionGroups}
        icon={sheetIcon}
        onAction={(action) => action.onClick()}
        onClose={() => setSheetOpened(false)}
        opened={sheetOpened}
        title={title}
      />
    </>
  );
}
