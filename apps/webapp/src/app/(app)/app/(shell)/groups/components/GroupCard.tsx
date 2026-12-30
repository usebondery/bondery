"use client";

import { DotsMenuButton, PersonAvatarGroup } from "@bondery/mantine-next";
import type { GroupWithCount } from "@bondery/schemas";
import {
  Box,
  Card,
  Group,
  Menu,
  MenuDropdown,
  MenuItem,
  MenuTarget,
  Stack,
  Text,
} from "@mantine/core";
import { IconCopy, IconEdit, IconFolderCog, IconTrash, IconUserPlus } from "@tabler/icons-react";
import { cn } from "cn";
import { type CSSProperties, type MouseEvent, type ReactNode, useState } from "react";
import {
  useCommonTranslations,
  useContactsTableTranslations,
  useGroupsPageTranslations,
} from "@/lib/i18n/generated/hooks";
import { nonEmpty } from "@/lib/shared/nonEmpty";
import classes from "./GroupCard.module.css";

// ── Color maps ──────────────────────────────────────────

type HighlightColor = "primary" | "green" | "red";

const BORDER_COLOR: Record<HighlightColor, string> = {
  green: "var(--mantine-color-green-filled)",
  primary: "var(--mantine-primary-color-filled)",
  red: "var(--mantine-color-red-filled)",
};

const ACTION_ICON_COLOR: Record<"primary" | "green", string> = {
  green: "var(--mantine-color-green-light-color)",
  primary: "var(--mantine-primary-color-light-color)",
};

const COMPACT_MIN_HEIGHT = 144;
const DEFAULT_MIN_HEIGHT = 172;

// ── Prop types ──────────────────────────────────────────

interface GroupCardCommonProps {
  cursorType?: "pointer" | "default";
  fullWidth?: boolean;
  highlightColor?: HighlightColor;
  interactive?: boolean;
  selected?: boolean;
  shadow?: string;
  showMenu?: boolean;
}

interface GroupEntityCardProps extends GroupCardCommonProps {
  group: GroupWithCount;
  onAddPeople: (group: GroupWithCount) => void;
  onClick: (groupId: string) => void;
  onDelete: (groupId: string) => void;
  onDuplicate: (group: GroupWithCount) => void;
  onEdit: (group: GroupWithCount) => void;
  variant?: "default" | "small";
}

interface GroupActionCardProps extends GroupCardCommonProps {
  actionColor?: "primary" | "green";
  actionIcon?: ReactNode;
  actionLabel: string;
  /** Match the size of the `small` entity card. Default true. */
  compact?: boolean;
  onActionClick: () => void;
  variant: "action";
}

type GroupCardProps = GroupEntityCardProps | GroupActionCardProps;

// ── Context menu ────────────────────────────────────────

function GroupCardMenu({
  group,
  menuOpened,
  setMenuOpened,
  onAddPeople,
  onEdit,
  onDuplicate,
  onDelete,
  iconSize,
}: {
  group: GroupWithCount;
  menuOpened: boolean;
  setMenuOpened: (opened: boolean) => void;
  onAddPeople: (group: GroupWithCount) => void;
  onEdit: (group: GroupWithCount) => void;
  onDuplicate: (group: GroupWithCount) => void;
  onDelete: (groupId: string) => void;
  iconSize: "sm" | "md";
}) {
  const t = useGroupsPageTranslations();
  const tCommon = useCommonTranslations();
  const tContactsTable = useContactsTableTranslations();

  return (
    <Menu onChange={setMenuOpened} opened={menuOpened} position="bottom-end" shadow="md">
      <MenuTarget>
        <DotsMenuButton
          aria-label={tContactsTable("MoreActions")}
          color="gray"
          data-menu-trigger
          onClick={(e) => {
            e.stopPropagation();
          }}
          opened={menuOpened}
          size={iconSize}
          variant="subtle"
        />
      </MenuTarget>
      <MenuDropdown>
        <MenuItem
          leftSection={<IconUserPlus size={16} />}
          onClick={(e) => {
            e.stopPropagation();
            setMenuOpened(false);
            onAddPeople(group);
          }}
        >
          {t("AddPeopleToGroup")}
        </MenuItem>
        <MenuItem
          leftSection={<IconEdit size={16} />}
          onClick={(e) => {
            e.stopPropagation();
            setMenuOpened(false);
            onEdit(group);
          }}
        >
          {t("Edit")}
        </MenuItem>
        <MenuItem
          leftSection={<IconCopy size={16} />}
          onClick={(e) => {
            e.stopPropagation();
            setMenuOpened(false);
            onDuplicate(group);
          }}
        >
          {t("Duplicate")}
        </MenuItem>
        <MenuItem
          color="red"
          leftSection={<IconTrash size={16} />}
          onClick={(e) => {
            e.stopPropagation();
            setMenuOpened(false);
            onDelete(group.id);
          }}
        >
          {tCommon("actions.delete")}
        </MenuItem>
      </MenuDropdown>
    </Menu>
  );
}

export const GROUP_CARD_MAX_WIDTH_BY_VARIANT: Record<"default" | "small" | "action", string> = {
  action: "14rem",
  default: "18rem",
  small: "14rem",
};

// ── Main component ──────────────────────────────────────

/** Tinted card for one group, or a dashed tile for an action such as creating a group. */
export function GroupCard(props: GroupCardProps) {
  const [menuOpened, setMenuOpened] = useState(false);
  const t = useGroupsPageTranslations();
  const {
    interactive = true,
    selected = false,
    showMenu = true,
    cursorType,
    fullWidth = false,
    highlightColor,
    shadow = "none",
  } = props;

  const variant = nonEmpty(props.variant) ?? "default";
  const maxWidth = fullWidth ? "100%" : GROUP_CARD_MAX_WIDTH_BY_VARIANT[variant];
  const cursor = nonEmpty(cursorType) ?? (interactive ? "pointer" : "default");

  // ── Action card ─────────────────────────────────────

  if (props.variant === "action") {
    const { actionColor = "primary", actionIcon, compact = true } = props;

    return (
      <Card
        className={cn("card-press-effect", classes["action"])}
        component="button"
        disabled={!interactive}
        maw={maxWidth}
        mih={compact ? COMPACT_MIN_HEIGHT : DEFAULT_MIN_HEIGHT}
        onClick={props.onActionClick}
        p={compact ? "sm" : "md"}
        radius="lg"
        shadow={shadow}
        style={{ cursor }}
        type="button"
        w="100%"
      >
        <Stack align="center" gap="xs">
          <Group c={ACTION_ICON_COLOR[actionColor]}>
            {actionIcon ?? <IconFolderCog size={20} />}
          </Group>
          <Text fw={600} size="sm">
            {props.actionLabel}
          </Text>
        </Stack>
      </Card>
    );
  }

  // ── Entity card ─────────────────────────────────────

  const { group } = props;
  const compact = variant === "small";
  const previewContacts = group.previewContacts ?? [];
  const outlineColor = nonEmpty(highlightColor) ?? (selected ? "primary" : undefined);
  const tint = {
    "--group-card-color": nonEmpty(group.color) ?? "var(--mantine-color-gray-5)",
  } as CSSProperties;

  const handleCardClick = (e: MouseEvent) => {
    if (!interactive) {
      return;
    }
    if ((e.target as HTMLElement).closest("[data-menu-trigger]")) {
      return;
    }
    props.onClick(group.id);
  };

  return (
    <Card
      bd={`1px solid ${outlineColor ? BORDER_COLOR[outlineColor] : "transparent"}`}
      className={cn("card-press-effect", classes["card"])}
      maw={maxWidth}
      mih={compact ? COMPACT_MIN_HEIGHT : DEFAULT_MIN_HEIGHT}
      onClick={handleCardClick}
      p={compact ? "sm" : "md"}
      radius="lg"
      shadow={shadow}
      style={{ ...tint, cursor }}
      w="100%"
    >
      {showMenu ? (
        <Box className="absolute top-2 right-2">
          <GroupCardMenu
            group={group}
            iconSize={compact ? "sm" : "md"}
            menuOpened={menuOpened}
            onAddPeople={props.onAddPeople}
            onDelete={props.onDelete}
            onDuplicate={props.onDuplicate}
            onEdit={props.onEdit}
            setMenuOpened={setMenuOpened}
          />
        </Box>
      ) : null}

      <Text component="span" fz={compact ? 28 : 36} lh={1} mih={compact ? 28 : 36}>
        {group.emoji}
      </Text>
      <Text fw={600} lineClamp={1} mt="sm" size={compact ? "sm" : "md"} title={group.label}>
        {group.label}
      </Text>
      <Text className={classes["count"]} size={compact ? "xs" : "sm"}>
        {t("ContactCount", { count: group.contactCount })}
      </Text>

      {/* The row keeps its height when a group is empty, so all cards line up. */}
      <Group className={classes["avatars"]} mih={26} mt="sm">
        {previewContacts.length > 0 ? (
          <PersonAvatarGroup
            people={previewContacts.map((contact) => ({
              avatar: contact.avatar,
              firstName: contact.firstName,
              id: contact.id,
              lastName: contact.lastName,
            }))}
            size="sm"
            totalCount={group.contactCount}
          />
        ) : null}
      </Group>
    </Card>
  );
}
