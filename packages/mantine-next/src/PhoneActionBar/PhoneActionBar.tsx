"use client";

import { ActionBar, Box, Modal, Stack, Text, UnstyledButton, VisuallyHidden } from "@mantine/core";
import { IconDots } from "@tabler/icons-react";
import { type ReactElement, type ReactNode, useRef, useState } from "react";
import { ActionIconButton } from "#ActionIconButton/ActionIconButton.js";
import { ModalTitle } from "#Modal/ModalTitle.js";

/** Above page content, below the navigation overlay (99) and every modal (200). */
const BAR_Z_INDEX = 90;

const BAR_POSITION = {
  bottom: "calc(var(--mantine-spacing-md) + env(safe-area-inset-bottom))",
  left: 0,
  right: 0,
};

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

/** One action of a `PhoneActionBar`. */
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

export interface PhoneActionBarProps<TAction extends PhoneAction> {
  actions: TAction[];
  /** Name of the bar and title of the sheet: the item, or a sentence such as "3 people selected". */
  label: string;
  moreActionsLabel: string;
  onAction: (action: TAction) => void;
  opened?: boolean;
  /** Set it for a bar that acts on selected rows. The bar shows the count and hides the page bar. */
  selectedCount?: number;
  sheetIcon: ReactNode;
}

/**
 * Floating bar with the main actions as icons, below `sm` only. The three-dot button opens a sheet
 * that lists every action with its label: first the ones that are not in the bar.
 *
 * `DataTable` renders it for selected rows, and the webapp `PageHeader` for the item of a page.
 */
export function PhoneActionBar<TAction extends PhoneAction>({
  actions,
  label,
  moreActionsLabel,
  onAction,
  opened = true,
  selectedCount,
  sheetIcon,
}: PhoneActionBarProps<TAction>): ReactElement {
  const [sheetOpened, setSheetOpened] = useState(false);
  const pendingActionRef = useRef<TAction | null>(null);

  const isSelection = selectedCount !== undefined;
  const barActions = actions.filter((action) => action.phonePlacement !== "menu");
  const menuActions = actions.filter((action) => action.phonePlacement === "menu");

  const handleSheetSelect = (action: TAction) => {
    pendingActionRef.current = action;
    setSheetOpened(false);
  };

  // An action can open its own sheet, so it starts after this one has left and returned the focus.
  const handleSheetExited = () => {
    const action = pendingActionRef.current;
    pendingActionRef.current = null;
    if (action) {
      onAction(action);
    }
  };

  return (
    <>
      <ActionBar
        aria-label={label}
        className="phoneActionBar"
        data-bulk-actions={isSelection || undefined}
        hiddenFrom="sm"
        opened={opened}
        position={BAR_POSITION}
        px="xs"
        py={4}
        radius="xl"
        shadow="md"
        zIndex={BAR_Z_INDEX}
      >
        {isSelection ? (
          <>
            <Text aria-hidden className="phoneActionCount" fw={600}>
              {selectedCount}
            </Text>
            <VisuallyHidden role="status">{label}</VisuallyHidden>
            <ActionBar.Divider />
          </>
        ) : null}
        {barActions.map((action) => (
          <ActionIconButton
            aria-label={action.label}
            className={action.color ? undefined : "phoneActionBarIcon"}
            color={action.color ?? "gray"}
            disabled={action.disabled}
            icon={action.icon}
            iconScale={0.5}
            key={action.key}
            loading={action.loading}
            onClick={() => onAction(action)}
            radius="xl"
            size={44}
            variant="subtle"
          />
        ))}
        <ActionIconButton
          aria-haspopup="dialog"
          aria-label={moreActionsLabel}
          className="phoneActionBarIcon"
          color="gray"
          icon={<IconDots />}
          iconScale={0.5}
          onClick={() => setSheetOpened(true)}
          radius="xl"
          size={44}
          variant="subtle"
        />
      </ActionBar>

      <Modal
        onClose={() => setSheetOpened(false)}
        onExitTransitionEnd={handleSheetExited}
        opened={sheetOpened}
        title={<ModalTitle icon={sheetIcon} text={label} />}
      >
        <Stack gap="md">
          <PhoneActionList actions={menuActions} onSelect={handleSheetSelect} />
          <PhoneActionList actions={barActions} onSelect={handleSheetSelect} />
        </Stack>
      </Modal>
    </>
  );
}
