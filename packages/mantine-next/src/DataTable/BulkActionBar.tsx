"use client";

import { ActionBar, Box, Modal, Stack, Text, UnstyledButton, VisuallyHidden } from "@mantine/core";
import { IconChecks, IconDots } from "@tabler/icons-react";
import { type ReactElement, useRef, useState } from "react";
import { ActionIconButton } from "#ActionIconButton/ActionIconButton.js";
import type { BulkAction } from "#DataTable/types.js";
import { ModalTitle } from "#Modal/ModalTitle.js";

/** Above page content, below the navigation overlay (99) and every modal (200). */
const BAR_Z_INDEX = 90;

const BAR_POSITION = {
  bottom: "calc(var(--mantine-spacing-md) + env(safe-area-inset-bottom))",
  left: 0,
  right: 0,
};

interface BulkActionBarProps {
  actions: BulkAction[];
  moreActionsLabel: string;
  onAction: (action: BulkAction) => void;
  selectedCount: number;
  /** Full sentence, for example "3 people selected". */
  selectedLabel: string;
}

function BulkActionList({
  actions,
  onSelect,
}: {
  actions: BulkAction[];
  onSelect: (action: BulkAction) => void;
}) {
  return (
    <div className="bulkActionList">
      {actions.map((action) => (
        <UnstyledButton
          className="bulkActionItem"
          disabled={action.disabled === true || action.loading === true}
          key={action.key}
          onClick={() => onSelect(action)}
        >
          <Box c={action.color} className="bulkActionItemIcon">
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

/**
 * Phone version of the bulk actions: a floating bar with the selected count and the main actions.
 * The three-dot button opens a sheet that lists every action with its label.
 */
export function BulkActionBar({
  actions,
  moreActionsLabel,
  onAction,
  selectedCount,
  selectedLabel,
}: BulkActionBarProps): ReactElement {
  const [sheetOpened, setSheetOpened] = useState(false);
  const pendingActionRef = useRef<BulkAction | null>(null);

  const barActions = actions.filter((action) => action.phonePlacement !== "menu");
  const menuActions = actions.filter((action) => action.phonePlacement === "menu");

  const handleSheetSelect = (action: BulkAction) => {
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
        aria-label={selectedLabel}
        className="bulkActionBar"
        data-bulk-actions
        hiddenFrom="sm"
        opened={selectedCount > 0}
        position={BAR_POSITION}
        px="xs"
        py={4}
        radius="xl"
        shadow="md"
        zIndex={BAR_Z_INDEX}
      >
        <Text aria-hidden className="bulkActionCount" fw={600}>
          {selectedCount}
        </Text>
        <VisuallyHidden role="status">{selectedLabel}</VisuallyHidden>
        <ActionBar.Divider />
        {barActions.map((action) => (
          <ActionIconButton
            aria-label={action.label}
            className={action.color ? undefined : "bulkActionBarIcon"}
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
        {menuActions.length > 0 ? (
          <ActionIconButton
            aria-haspopup="dialog"
            aria-label={moreActionsLabel}
            className="bulkActionBarIcon"
            color="gray"
            icon={<IconDots />}
            iconScale={0.5}
            onClick={() => setSheetOpened(true)}
            radius="xl"
            size={44}
            variant="subtle"
          />
        ) : null}
      </ActionBar>

      <Modal
        onClose={() => setSheetOpened(false)}
        onExitTransitionEnd={handleSheetExited}
        opened={sheetOpened}
        title={<ModalTitle icon={<IconChecks size={24} />} text={selectedLabel} />}
      >
        <Stack gap="md">
          <BulkActionList actions={menuActions} onSelect={handleSheetSelect} />
          <BulkActionList actions={barActions} onSelect={handleSheetSelect} />
        </Stack>
      </Modal>
    </>
  );
}
