"use client";

import { Menu, type MenuProps } from "@mantine/core";
import { type ReactElement, type ReactNode, useRef, useState } from "react";
import { PhoneActionSheet } from "#PhoneActionBar/PhoneActionSheet.js";
import { ActionMenuGroups, type ListRowAction } from "#RowActionsMenu/ActionMenuGroups.js";
import { PHONE_MEDIA_QUERY } from "#utils/phoneMediaQuery.js";

export interface AdaptiveActionMenuProps {
  /** One list per group. A line separates the groups in the menu, and a sheet gives each a card. */
  actionGroups: ListRowAction[][];
  /** The button that opens the actions. It must accept a ref and `onClick`. */
  children: ReactNode;
  position?: MenuProps["position"];
  /** Shown above the actions in the sheet, such as the photo that they change. */
  sheetHeader?: ReactNode;
  sheetIcon: ReactNode;
  sheetTitle: string;
}

/** One button that opens its actions as a menu on desktop and as a sheet below `sm`. */
export function AdaptiveActionMenu({
  actionGroups,
  children,
  position = "bottom-start",
  sheetHeader,
  sheetIcon,
  sheetTitle,
}: AdaptiveActionMenuProps): ReactElement {
  const [menuOpened, setMenuOpened] = useState(false);
  const [sheetOpened, setSheetOpened] = useState(false);
  const pendingActionRef = useRef<ListRowAction | null>(null);

  // The menu returns the focus to its button when it closes. The action starts after that, as in
  // the sheet, so it can move the focus or open a dialog.
  const menuGroups = actionGroups.map((actions) =>
    actions.map((action) => ({
      ...action,
      onClick: () => {
        pendingActionRef.current = action;
      },
    })),
  );

  const handleMenuExited = () => {
    const action = pendingActionRef.current;
    pendingActionRef.current = null;
    action?.onClick();
  };

  const handleMenuChange = (opened: boolean) => {
    if (opened && window.matchMedia(PHONE_MEDIA_QUERY).matches) {
      setSheetOpened(true);
      return;
    }
    setMenuOpened(opened);
  };

  return (
    <>
      <Menu
        onChange={handleMenuChange}
        onExitTransitionEnd={handleMenuExited}
        opened={menuOpened}
        position={position}
        shadow="md"
      >
        <Menu.Target>{children}</Menu.Target>
        <Menu.Dropdown>
          <ActionMenuGroups actionGroups={menuGroups} />
        </Menu.Dropdown>
      </Menu>
      <PhoneActionSheet
        actionGroups={actionGroups}
        header={sheetHeader}
        icon={sheetIcon}
        onAction={(action) => action.onClick()}
        onClose={() => setSheetOpened(false)}
        opened={sheetOpened}
        title={sheetTitle}
      />
    </>
  );
}
