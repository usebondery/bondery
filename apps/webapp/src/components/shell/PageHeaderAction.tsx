"use client";

import {
  ActionIconButton,
  ActionIconLink,
  type AppHref,
  ButtonLink,
} from "@bondery/mantine-next";
import {
  type ActionIconProps,
  Button,
  type ButtonVariant,
  Group,
  Text,
  Tooltip,
} from "@mantine/core";
import type { Icon } from "@tabler/icons-react";
import { type CommandId, CommandShortcutHint } from "@/lib/commands";

interface PageHeaderActionBase {
  /** Command whose hotkey shows in the desktop tooltip. */
  commandId?: CommandId;
  icon: Icon;
  /** Button label on desktop and accessible name of the icon button on a phone. */
  label: string;
  loading?: boolean;
  /** `floating` (default) or an icon button in the title row, for an action used now and then. */
  phonePlacement?: "floating" | "header";
}

/** One page action. `PageHeader` renders it as a button on desktop and an icon on a phone. */
export type PageHeaderAction = PageHeaderActionBase &
  (
    | { href: AppHref; onClick?: never; scroll?: boolean }
    | { href?: never; onClick: () => void; scroll?: never }
  );

export function PageHeaderActionButton({
  action,
  variant = "filled",
}: {
  action: PageHeaderAction;
  variant?: ButtonVariant;
}) {
  const { commandId, icon: ActionIcon, label, loading } = action;
  const sharedProps = {
    children: label,
    leftSection: <ActionIcon size={16} />,
    loading,
    size: "md",
    variant,
  };
  const button = action.href ? (
    <ButtonLink href={action.href} scroll={action.scroll} {...sharedProps} />
  ) : (
    <Button onClick={action.onClick} {...sharedProps} />
  );

  if (!commandId) {
    return button;
  }

  return (
    <Tooltip
      label={
        <Group gap="xs" wrap="nowrap">
          <Text inherit size="xs">
            {label}
          </Text>
          <CommandShortcutHint commandId={commandId} />
        </Group>
      }
    >
      {button}
    </Tooltip>
  );
}

export function PageHeaderActionIcon({
  action,
  ...iconProps
}: { action: PageHeaderAction; iconScale?: number } & Omit<ActionIconProps, "children">) {
  const { icon: ActionIcon, label, loading } = action;
  const sharedProps = { icon: <ActionIcon />, loading, variant: "default", ...iconProps };

  return action.href ? (
    <ActionIconLink ariaLabel={label} href={action.href} scroll={action.scroll} {...sharedProps} />
  ) : (
    <ActionIconButton aria-label={label} onClick={action.onClick} {...sharedProps} />
  );
}
