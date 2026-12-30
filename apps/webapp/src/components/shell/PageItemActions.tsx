"use client";

import { DotsMenuButton, PhoneActionBar } from "@bondery/mantine-next";
import { Box, Menu, MenuItem, Tooltip } from "@mantine/core";
import type { Icon } from "@tabler/icons-react";
import { useState } from "react";

/** One action on the item that a page shows, such as a person or a group. */
export interface PageItemAction {
  color?: string;
  /** Set `false` for an action that desktop shows elsewhere on the page. */
  desktopMenu?: boolean;
  disabled?: boolean;
  /** Why the action is disabled: a tooltip on desktop, text in the sheet on a phone. */
  disabledTooltip?: string;
  icon: Icon;
  key: string;
  label: string;
  onClick: () => void;
  /** `bar` shows the icon in the floating bar, for three actions at most. Default: `menu`. */
  phonePlacement?: "bar" | "menu";
}

/** Actions on the item of a page: a kebab menu on desktop, a floating bar on a phone. */
export interface PageItemActions {
  actions: PageItemAction[];
  /** Accessible name of the kebab and of the three-dot button. */
  menuLabel: string;
  /** Set `false` on a page with its own bar at the bottom, such as the chat composer. */
  phoneBar?: boolean;
  /** Name of the item. Title of the sheet on a phone. */
  title: string;
}

/** Kebab menu from `sm` up. `PageHeader` renders it last, after the page actions. */
export function PageItemMenu({ actions, menuLabel }: PageItemActions) {
  const [opened, setOpened] = useState(false);
  const menuActions = actions.filter((action) => action.desktopMenu !== false);

  if (menuActions.length === 0) {
    return null;
  }

  return (
    <Box visibleFrom="sm">
      <Menu onChange={setOpened} opened={opened} position="bottom-end" shadow="md">
        <Menu.Target>
          <DotsMenuButton aria-label={menuLabel} opened={opened} size="xl" />
        </Menu.Target>
        <Menu.Dropdown>
          {menuActions.map(
            ({ color, disabled, disabledTooltip, icon: ActionIcon, key, label, onClick }) => (
              <Tooltip disabled={!(disabled && disabledTooltip)} key={key} label={disabledTooltip}>
                <div>
                  <MenuItem
                    color={color}
                    disabled={disabled}
                    leftSection={<ActionIcon size={16} />}
                    onClick={onClick}
                  >
                    {label}
                  </MenuItem>
                </div>
              </Tooltip>
            ),
          )}
        </Menu.Dropdown>
      </Menu>
    </Box>
  );
}

/** Floating bar below `sm`. It hides while table rows are selected. */
export function PageItemActionBar({
  actions,
  icon: PageIcon,
  menuLabel,
  title,
}: PageItemActions & { icon: Icon }) {
  return (
    <PhoneActionBar
      actions={actions.map(({ icon: ActionIcon, phonePlacement = "menu", ...action }) => ({
        ...action,
        icon: <ActionIcon />,
        phonePlacement,
      }))}
      label={title}
      moreActionsLabel={menuLabel}
      onAction={(action) => action.onClick()}
      sheetIcon={<PageIcon size={24} />}
    />
  );
}
