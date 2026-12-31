"use client";

import { Box, getDefaultZIndex, Modal, Stack, Text, UnstyledButton } from "@mantine/core";
import { type ReactElement, type ReactNode, useRef } from "react";
import { ModalTitle } from "#Modal/ModalTitle.js";

function PhoneActionList<TAction extends PhoneAction>({
  actions,
  onSelect,
}: {
  actions: TAction[];
  onSelect: (action: TAction) => void;
}) {
  if (actions.length === 0) {
    return null;
  }

  return (
    <div className="phoneActionList">
      {actions.map((action) => (
        <UnstyledButton
          className="phoneActionItem"
          disabled={action.disabled === true || action.loading === true}
          key={action.key}
          onClick={() => onSelect(action)}
        >
          <Box c={action.color} className="phoneActionItemIcon">
            {action.icon}
          </Box>
          <div>
            <Text c={action.color}>{action.label}</Text>
            {action.disabled && action.disabledTooltip ? (
              <Text c="dimmed" size="sm">
                {action.disabledTooltip}
              </Text>
            ) : null}
          </div>
        </UnstyledButton>
      ))}
    </div>
  );
}

/** One action of a `PhoneActionBar` or a `PhoneActionSheet`. */
export interface PhoneAction {
  /** Color of the icon and the label, such as `red` for delete. */
  color?: string;
  disabled?: boolean;
  /** Why the action is disabled. The sheet shows it as text, because a phone has no tooltip. */
  disabledTooltip?: string;
  icon?: ReactNode;
  key: string;
  label: string;
  loading?: boolean;
  /**
   * `bar` (default) shows the icon in the floating bar, `menu` puts the action behind the
   * three-dot button only. The bar has room for three actions.
   */
  phonePlacement?: "bar" | "menu";
}

export interface PhoneActionSheetProps<TAction extends PhoneAction> {
  /** One card of actions per list. An empty list renders nothing. */
  actionGroups: TAction[][];
  /** Shown above the actions, such as the photo that they change. */
  header?: ReactNode;
  icon: ReactNode;
  onAction: (action: TAction) => void;
  onClose: () => void;
  opened: boolean;
  title: string;
}

/** Sheet that lists actions with their icon and label. For phones, where a menu is too small. */
export function PhoneActionSheet<TAction extends PhoneAction>({
  actionGroups,
  header,
  icon,
  onAction,
  onClose,
  opened,
  title,
}: PhoneActionSheetProps<TAction>): ReactElement {
  const pendingActionRef = useRef<TAction | null>(null);

  const handleSelect = (action: TAction) => {
    pendingActionRef.current = action;
    onClose();
  };

  // An action can open its own sheet, so it starts after this one has left and returned the focus.
  const handleExited = () => {
    const action = pendingActionRef.current;
    pendingActionRef.current = null;
    if (action) {
      onAction(action);
    }
  };

  return (
    <Modal
      onClose={onClose}
      onExitTransitionEnd={handleExited}
      opened={opened}
      title={<ModalTitle icon={icon} text={title} />}
      // The layer of a menu, so a sheet that a dialog opens is above that dialog.
      zIndex={getDefaultZIndex("popover")}
    >
      <Stack gap="md">
        {header}
        {actionGroups.map((actions) => (
          <PhoneActionList
            actions={actions}
            key={actions.map((action) => action.key).join()}
            onSelect={handleSelect}
          />
        ))}
      </Stack>
    </Modal>
  );
}
