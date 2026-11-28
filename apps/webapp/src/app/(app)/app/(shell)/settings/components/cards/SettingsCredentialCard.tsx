"use client";

import { ActionIconButton } from "@bondery/mantine-next";
import { Box, Card, Flex, Group, Text, type TextProps, ThemeIcon, Tooltip } from "@mantine/core";
import { IconTrash } from "@tabler/icons-react";
import type { ReactNode } from "react";

const LAST_USED_COLUMN_WIDTH = 180;

type SettingsCredentialCardProps = {
  children?: ReactNode;
  deleteAriaLabel: string;
  deleteTooltip?: string;
  icon: ReactNode;
  iconTooltip?: string;
  label: ReactNode;
  lastUsedLabel: string;
  /** Shown on hover over the last-used text, for example the exact date and time. */
  lastUsedTooltip?: string;
  /** Mantine color for the last-used text. Use `orange` to flag a stale credential. */
  lastUsedColor?: string;
  onDelete: () => void;
  /** Phone: name and revoke, then the control, then the date. From `sm`, one row. */
  stackBelowSm?: boolean;
};

export function SettingsCredentialCard({
  children,
  deleteAriaLabel,
  deleteTooltip,
  icon,
  iconTooltip,
  label,
  lastUsedLabel,
  lastUsedTooltip,
  lastUsedColor = "dimmed",
  onDelete,
  stackBelowSm = false,
}: SettingsCredentialCardProps) {
  const iconNode = (
    <ThemeIcon color="gray" radius="md" size="lg" variant="light">
      {icon}
    </ThemeIcon>
  );

  const renderDeleteButton = () => {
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

  if (!stackBelowSm) {
    return (
      <Card padding="sm" radius="md" withBorder>
        <Group align="center" gap="sm" wrap="nowrap">
          {labeledIcon}

          <Box style={{ flex: 1, minWidth: 120 }}>{label}</Box>

          {children}

          {renderLastUsed({ w: LAST_USED_COLUMN_WIDTH })}

          {renderDeleteButton()}
        </Group>
      </Card>
    );
  }

  return (
    <Card padding="sm" radius="md" withBorder>
      <Flex
        align={{ base: "stretch", sm: "center" }}
        direction={{ base: "column", sm: "row" }}
        gap="sm"
        wrap="nowrap"
      >
        <Group align="center" gap="sm" style={{ flex: "1 1 auto", minWidth: 0 }} wrap="nowrap">
          {labeledIcon}
          <Box style={{ flex: 1, minWidth: 0 }}>{label}</Box>
          <Box hiddenFrom="sm">{renderDeleteButton()}</Box>
        </Group>

        {children ? (
          <Box style={{ flexShrink: 0 }} w={{ base: "100%", sm: "auto" }}>
            {children}
          </Box>
        ) : null}

        {renderLastUsed({ w: { base: "auto", sm: LAST_USED_COLUMN_WIDTH } })}

        <Box visibleFrom="sm">{renderDeleteButton()}</Box>
      </Flex>
    </Card>
  );
}
