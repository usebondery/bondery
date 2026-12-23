"use client";

import { Badge, type BadgeProps, type MantineColor } from "@mantine/core";
import type { ReactElement, ReactNode } from "react";
import {
  type PersonChipSize,
  personChipBadgeStyles,
  personChipBadgeVars,
  personChipSizes,
} from "#PersonChip/personChipLayout.js";
import { PhotoAvatar } from "#PhotoAvatar/index.js";
import { getAvatarColorFromName } from "#utils/avatarColor.js";

export interface PersonChipProps {
  avatar?: string | null;
  avatarEdge?: boolean;
  badgeVariant?: BadgeProps["variant"];
  color?: MantineColor;
  disabled?: boolean;
  firstName: string;
  hasPerson?: boolean;
  interactive?: boolean;
  /** Overrides `firstName` + `lastName` when set (placeholder / formatted names). */
  label?: string;
  lastName?: string | null;
  onClick?: () => void;
  rightSection?: ReactNode;
  size?: PersonChipSize;
  /**
   * Lets the chip shrink and ellipsize the name instead of holding its full
   * content width. Use it in a row that must not overflow, such as a merge
   * suggestion card on a narrow screen.
   */
  truncate?: boolean;
}

/**
 * Next-free person badge. Webapp `nextjs/PersonChip` wraps this with Next.js
 * `Link` and Combobox. The Chrome extension must import this subpath, not
 * `nextjs/PersonChip`.
 */
export function PersonChip({
  firstName,
  lastName,
  avatar,
  size = "md",
  onClick,
  color = "branding-primary",
  avatarEdge = true,
  badgeVariant = "light",
  disabled = false,
  hasPerson = true,
  interactive,
  label,
  rightSection,
  truncate = false,
}: PersonChipProps): ReactElement {
  const lastNameSuffix = lastName ? ` ${lastName}` : "";
  const fullName = (label ?? `${firstName}${lastNameSuffix}`).trim();
  const sizes = personChipSizes(size);
  const personAvatarColor = color === "gray" ? "gray" : getAvatarColorFromName(firstName, lastName);
  const isInteractive = interactive ?? Boolean(onClick);

  return (
    <Badge
      color={color}
      leftSection={
        hasPerson ? (
          <span style={{ alignItems: "center", display: "inline-flex" }}>
            <PhotoAvatar
              color={personAvatarColor}
              name={fullName}
              radius="xl"
              size={avatarEdge ? sizes.avatarEdgeSize : sizes.avatarSize}
              src={avatar ?? undefined}
            />
          </span>
        ) : undefined
      }
      onClick={onClick}
      rightSection={
        rightSection !== undefined ? (
          <span
            style={{
              alignItems: "center",
              display: "inline-flex",
              marginInlineEnd: -2,
            }}
          >
            {rightSection}
          </span>
        ) : undefined
      }
      size={sizes.badgeSize}
      styles={personChipBadgeStyles({
        avatarEdge,
        disabled,
        hasEndSection: Boolean(rightSection),
        hasPerson,
        interactive: isInteractive,
        size,
        truncate,
      })}
      variant={badgeVariant}
      vars={personChipBadgeVars(size)}
    >
      {fullName}
    </Badge>
  );
}
