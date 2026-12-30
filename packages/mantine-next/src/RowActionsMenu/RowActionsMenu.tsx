"use client";

import { Box, Loader, Menu, MenuDivider, MenuItem, Tooltip } from "@mantine/core";
import { Fragment, type ReactElement, type ReactNode, useState } from "react";
import { DotsMenuButton } from "#DotsMenuButton/DotsMenuButton.js";
import { type PhoneAction, PhoneActionSheet } from "#PhoneActionBar/PhoneActionSheet.js";

function RowMenuItem({ action }: { action: ListRowAction }) {
  return (
    <Tooltip
      disabled={!(action.disabled && action.disabledTooltip)}
      label={action.disabledTooltip ?? ""}
    >
      {/* A disabled item sends no pointer events, so the tooltip needs an element around it. */}
      <div>
        <MenuItem
          color={action.color}
          disabled={action.disabled === true || action.loading === true}
          leftSection={action.loading ? <Loader size={16} /> : action.icon}
          onClick={action.onClick}
        >
          {action.label}
        </MenuItem>
      </div>
    </Tooltip>
  );
}

export interface ListRowAction
  extends Pick<
    PhoneAction,
    "color" | "disabled" | "disabledTooltip" | "icon" | "key" | "label" | "loading"
  > {
  onClick: () => void;
}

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
            {actionGroups.map((actions, index) => (
              <Fragment key={actions.map((action) => action.key).join()}>
                {index > 0 ? <MenuDivider /> : null}
                {actions.map((action) => (
                  <RowMenuItem action={action} key={action.key} />
                ))}
              </Fragment>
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
