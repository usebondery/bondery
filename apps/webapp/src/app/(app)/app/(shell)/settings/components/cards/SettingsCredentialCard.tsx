"use client";

import { ActionIconButton, DotsMenuButton } from "@bondery/mantine-next";
import {
  Box,
  Card,
  Flex,
  Group,
  type MantineColor,
  Menu,
  MenuDropdown,
  MenuItem,
  MenuTarget,
  Stack,
  Text,
  type TextProps,
  ThemeIcon,
  Tooltip,
} from "@mantine/core";
import { IconTrash } from "@tabler/icons-react";
import { type ReactNode, useState } from "react";
import { SettingsBlock } from "../layout/SettingsGroup";

const LAST_USED_COLUMN_WIDTH = 180;

/** One entry of the card's three-dot menu. */
type SettingsCredentialAction = {
  /** Mantine color of the entry. Use `red` for a destructive one. */
  color?: MantineColor;
  /** Tabler icon element at the left of the label. Pass it without a size. */
  icon: ReactNode;
  /** Stable React key. */
  id: string;
  label: string;
  onClick: () => void;
};

/** The card's one action: a delete button. */
type SingleActionProps = {
  actions?: never;
  actionsAriaLabel?: never;
  deleteAriaLabel: string;
  deleteTooltip?: string;
  onDelete: () => void;
};

/** Several actions, in a three-dot menu that replaces the delete button. */
type MenuActionProps = {
  actions: SettingsCredentialAction[];
  /** Accessible name of the three-dot button. */
  actionsAriaLabel: string;
  deleteAriaLabel?: never;
  deleteTooltip?: never;
  onDelete?: never;
};

type SettingsCredentialCardProps = {
  children?: ReactNode;
  icon: ReactNode;
  iconTooltip?: string;
  /** A row of a `SettingsGroup` in place of a card of its own, as in a dialog. */
  isRow?: boolean;
  label: ReactNode;
  lastUsedLabel: string;
  /** Shown on hover over the last-used text, for example the exact date and time. */
  lastUsedTooltip?: string;
  /** Mantine color for the last-used text. Use `orange` to flag a stale credential. */
  lastUsedColor?: string;
} & (SingleActionProps | MenuActionProps);

function ActionsMenu({
  actions,
  ariaLabel,
}: {
  actions: SettingsCredentialAction[];
  ariaLabel: string;
}) {
  const [isOpened, setIsOpened] = useState(false);

  return (
    <Menu onChange={setIsOpened} opened={isOpened} position="bottom-end" shadow="md">
      <MenuTarget>
        <DotsMenuButton
          aria-label={ariaLabel}
          opened={isOpened}
          size="sm"
          style={{ flexShrink: 0 }}
          variant="subtle"
        />
      </MenuTarget>
      <MenuDropdown>
        {actions.map((action) => (
          <MenuItem
            color={action.color}
            key={action.id}
            leftSection={action.icon}
            onClick={action.onClick}
          >
            {action.label}
          </MenuItem>
        ))}
      </MenuDropdown>
    </Menu>
  );
}

/** Phone: name and actions, then the control, then the date. From `sm`, one row. */
export function SettingsCredentialCard({
  actions,
  actionsAriaLabel,
  children,
  deleteAriaLabel,
  deleteTooltip,
  icon,
  iconTooltip,
  isRow = false,
  label,
  lastUsedLabel,
  lastUsedTooltip,
  lastUsedColor = "dimmed",
  onDelete,
}: SettingsCredentialCardProps) {
  const iconNode = (
    <ThemeIcon color="gray" radius="md" size="lg" variant="light">
      {icon}
    </ThemeIcon>
  );

  const renderActions = () => {
    if (actions) {
      return <ActionsMenu actions={actions} ariaLabel={actionsAriaLabel} />;
    }

    const deleteButton = (
      <ActionIconButton
        aria-label={deleteAriaLabel}
        color="red"
        icon={<IconTrash />}
        onClick={onDelete}
        size="sm"
        style={{ flexShrink: 0 }}
        variant="subtle"
      />
    );

    return deleteTooltip ? <Tooltip label={deleteTooltip}>{deleteButton}</Tooltip> : deleteButton;
  };

  const renderLastUsed = ({ w }: { w: TextProps["w"] }) => {
    const text = (
      <Text c={lastUsedColor} size="xs" style={{ flexShrink: 0 }} truncate w={w}>
        {lastUsedLabel}
      </Text>
    );

    return lastUsedTooltip ? <Tooltip label={lastUsedTooltip}>{text}</Tooltip> : text;
  };

  const labeledIcon = iconTooltip ? <Tooltip label={iconTooltip}>{iconNode}</Tooltip> : iconNode;

  const content = (
    <Flex
      align={{ base: "stretch", sm: "center" }}
      direction={{ base: "column", sm: "row" }}
      gap="sm"
      wrap="nowrap"
    >
      <Group align="center" gap="sm" style={{ flex: "1 1 auto", minWidth: 0 }} wrap="nowrap">
        {labeledIcon}
        <Box style={{ flex: 1, minWidth: 0 }}>{label}</Box>
        <Box hiddenFrom="sm">{renderActions()}</Box>
      </Group>

      {children ? (
        <Box style={{ flexShrink: 0 }} w={{ base: "100%", sm: "auto" }}>
          {children}
        </Box>
      ) : null}

      {renderLastUsed({ w: { base: "auto", sm: LAST_USED_COLUMN_WIDTH } })}

      <Box visibleFrom="sm">{renderActions()}</Box>
    </Flex>
  );

  // The settings column is narrower than a dialog, so a control beside the name hides the name.
  if (isRow && children !== undefined) {
    return (
      <SettingsBlock>
        <Stack gap="sm">
          <Group gap="sm" wrap="nowrap">
            {labeledIcon}
            <Box style={{ flex: 1, minWidth: 0 }}>{label}</Box>
            {renderActions()}
          </Group>
          <Group gap="sm" justify="space-between">
            {children}
            {renderLastUsed({ w: "auto" })}
          </Group>
        </Stack>
      </SettingsBlock>
    );
  }

  return isRow ? (
    <SettingsBlock>{content}</SettingsBlock>
  ) : (
    <Card padding="sm" radius="md" withBorder>
      {content}
    </Card>
  );
}

export type { SettingsCredentialAction };
