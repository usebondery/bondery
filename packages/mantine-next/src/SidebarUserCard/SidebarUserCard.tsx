"use client";

import { Box, Group, Text, Tooltip, UnstyledButton } from "@mantine/core";
import { useHover } from "@mantine/hooks";
import type { CSSProperties, ReactElement, ReactNode, Ref } from "react";
import {
  ITEM_PADDING,
  NAV_LINK_ITEM_BORDER_RADIUS,
  sidebarRowBackground,
} from "#SidebarNavItem/sidebarNavStyles.js";

const LINE_STYLE: CSSProperties = {
  lineHeight: 1.2,
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
};

export interface SidebarUserCardProps {
  active?: boolean;
  /** Accessible name of the card, and its tooltip in the collapsed rail. */
  ariaLabel: string;
  /** A 26px avatar (`size="sm"`). */
  avatar: ReactNode;
  collapsed?: boolean;
  name: string;
  /** Button form. */
  onClick?: () => void;
  /** Link form. The caller supplies the element, so the package needs no router. */
  renderLink?: (props: Record<string, unknown>) => ReactElement;
}

/** The signed-in user at the foot of a sidebar. It has the same metrics as a nav row. */
export function SidebarUserCard({
  active = false,
  ariaLabel,
  avatar,
  collapsed = false,
  name,
  onClick,
  renderLink,
}: SidebarUserCardProps): ReactElement {
  const { hovered, ref } = useHover<HTMLElement>();

  // No inline transition: `button-scale-effect` already transitions transform, filter and
  // background colour, and an inline one would override it.
  const style: CSSProperties = {
    backgroundColor: sidebarRowBackground(active, hovered),
    borderRadius: NAV_LINK_ITEM_BORDER_RADIUS,
    color: active ? "white" : "inherit",
    ...ITEM_PADDING,
    textDecoration: "none",
    width: "100%",
  };
  const ariaProps = {
    "aria-current": active ? ("page" as const) : undefined,
    "aria-label": ariaLabel,
  };
  const color = active ? "white" : undefined;

  const content = (
    <>
      {/* Same 20px slot as a nav icon, so the avatar lines up. It overflows 3px per side. */}
      <Box
        style={{
          alignItems: "center",
          display: "flex",
          flexShrink: 0,
          justifyContent: "center",
          overflow: "visible",
          width: "var(--sidebar-nav-icon-size)",
        }}
      >
        {avatar}
      </Box>
      {collapsed ? null : (
        <Box style={{ flex: 1, minWidth: 0, textAlign: "start" }}>
          <Text c={color} fw={500} size="sm" style={LINE_STYLE}>
            {name}
          </Text>
        </Box>
      )}
    </>
  );

  return (
    <Tooltip disabled={!collapsed} label={ariaLabel} position="right">
      {renderLink ? (
        <Group
          {...ariaProps}
          className="button-scale-effect mantine-focus-auto"
          gap="sm"
          justify="flex-start"
          ref={ref as Ref<HTMLDivElement>}
          renderRoot={renderLink}
          style={style}
          wrap="nowrap"
        >
          {content}
        </Group>
      ) : (
        <UnstyledButton
          {...ariaProps}
          className="button-scale-effect"
          onClick={onClick}
          ref={ref as Ref<HTMLButtonElement>}
          style={{
            ...style,
            alignItems: "center",
            display: "flex",
            gap: "var(--mantine-spacing-sm)",
          }}
        >
          {content}
        </UnstyledButton>
      )}
    </Tooltip>
  );
}
