"use client";

import { Box, Menu, MenuItem } from "@mantine/core";
import { type ReactElement, type ReactNode, useState } from "react";
import { DotsMenuButton } from "#DotsMenuButton/DotsMenuButton.js";
import { type PhoneAction, PhoneActionSheet } from "#PhoneActionBar/PhoneActionSheet.js";

export interface ListRowAction extends Pick<PhoneAction, "color" | "icon" | "key" | "label"> {
  onClick: () => void;
}

export interface RowActionsMenuProps {
  actions: ListRowAction[];
  /** A line above the actions that helps to tell the row apart, such as the start of a key. */
  description?: ReactNode;
  /** Accessible name of the three-dot button. Include the name of the row. */
  label: string;
  sheetIcon: ReactNode;
  /** Name of the row. Title of the sheet on a phone. */
  title: string;
}

/** Three-dot button of a list row: a menu on desktop, a sheet below `sm`. */
export function RowActionsMenu({
  actions,
  description,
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
            {description ? <Menu.Label>{description}</Menu.Label> : null}
            {actions.map((action) => (
              <MenuItem
                color={action.color}
                key={action.key}
                leftSection={action.icon}
                onClick={action.onClick}
              >
                {action.label}
              </MenuItem>
            ))}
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
        actionGroups={[actions]}
        description={description}
        icon={sheetIcon}
        onAction={(action) => action.onClick()}
        onClose={() => setSheetOpened(false)}
        opened={sheetOpened}
        title={title}
      />
    </>
  );
}
