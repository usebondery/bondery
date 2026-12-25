"use client";

import { Group, Indicator, Text, Tooltip, UnstyledButton, VisuallyHidden } from "@mantine/core";
import { useHover } from "@mantine/hooks";
import type { ComponentType, ReactElement, ReactNode, Ref } from "react";
import {
  ITEM_PADDING,
  NAV_LINK_ITEM_BORDER_RADIUS,
  sidebarRowBackground,
} from "#SidebarNavItem/sidebarNavStyles.js";

interface SidebarNavItemProps {
  active?: boolean;
  /** Draw a subtle border around the item, for example on a search trigger. */
  bordered?: boolean;
  collapsed?: boolean;
  /** Render the label dimmed, without the default weight. */
  dimLabel?: boolean;
  icon: ComponentType<{ size?: number; stroke?: number }>;
  /** Status dot on the icon. The colour is yellow by default. `label` is for screen readers. */
  indicator?: { color?: string; label?: string } | null;
  label: string;
  /** Button form. */
  onClick?: () => void;
  /** Link form. The caller supplies the element, so the package needs no router. */
  renderLink?: (props: Record<string, unknown>) => ReactElement;
  /** Content after the label when the sidebar is expanded. */
  rightSection?: ReactNode;
}

/** The icon with its status dot, then the label and the right section when expanded. */
function ItemContent({
  active,
  collapsed,
  dimLabel,
  icon: Icon,
  indicator,
  label,
  rightSection,
}: Pick<
  SidebarNavItemProps,
  "active" | "collapsed" | "dimLabel" | "icon" | "indicator" | "label" | "rightSection"
>): ReactElement {
  let labelColor: "white" | "dimmed" | undefined = dimLabel ? "dimmed" : undefined;
  if (active) {
    labelColor = "white";
  }

  return (
    <>
      <Indicator
        color={indicator?.color ?? "yellow"}
        disabled={!indicator}
        inline
        position="top-end"
        // A flex box, so an inline `svg` adds no descender space on a page without a CSS reset.
        style={{ color: active ? "white" : undefined, display: "flex" }}
        withBorder
      >
        <Icon size={20} stroke={1.5} />
      </Indicator>
      {collapsed ? null : (
        <>
          <Text
            c={labelColor}
            fw={dimLabel ? undefined : 500}
            size="sm"
            style={{ flex: 1, lineHeight: 1.2, minWidth: 0 }}
          >
            {label}
          </Text>
          {indicator?.label ? <VisuallyHidden>, {indicator.label}</VisuallyHidden> : null}
          {rightSection ? (
            <div style={{ alignItems: "center", display: "flex", flexShrink: 0, lineHeight: 1 }}>
              {rightSection}
            </div>
          ) : null}
        </>
      )}
    </>
  );
}

/** The name of a rail item, with its right section, for example a shortcut. */
function RailTooltip({
  label,
  rightSection,
}: Pick<SidebarNavItemProps, "label" | "rightSection">): ReactNode {
  if (!rightSection) {
    return label;
  }
  return (
    <Group gap="xs" wrap="nowrap">
      <Text inherit size="xs">
        {label}
      </Text>
      {rightSection}
    </Group>
  );
}

function SidebarNavItem({
  active = false,
  bordered,
  collapsed = false,
  dimLabel,
  icon: Icon,
  indicator,
  label,
  onClick,
  renderLink,
  rightSection,
}: SidebarNavItemProps): ReactElement {
  const { hovered, ref } = useHover<HTMLElement>();

  // The active page shows by background colour only. `button-scale-effect-active` would keep
  // the press filter on, which tints the white text gray and shrinks the row.
  const sharedStyle = {
    backgroundColor: sidebarRowBackground(active, hovered),
    color: active ? "white" : "inherit",
    ...ITEM_PADDING,
    borderRadius: NAV_LINK_ITEM_BORDER_RADIUS,
    width: "100%",
    // The outline sits outside the box model, so it does not shrink the padding area.
    ...(bordered && { outline: "1px solid var(--mantine-color-default-border)" }),
  } as const;

  const indicatorLabel = indicator?.label;
  // In the rail the label is not drawn, so the row needs its name from an attribute.
  const railName = indicatorLabel ? `${label}, ${indicatorLabel}` : label;
  const ariaProps = {
    "aria-current": active ? ("page" as const) : undefined,
    "aria-label": collapsed ? railName : undefined,
  };

  const content = (
    <ItemContent
      active={active}
      collapsed={collapsed}
      dimLabel={dimLabel}
      icon={Icon}
      indicator={indicator}
      label={label}
      rightSection={rightSection}
    />
  );

  const item = renderLink ? (
    <Group
      {...ariaProps}
      className="button-scale-effect mantine-focus-auto"
      gap="sm"
      justify="flex-start"
      ref={ref as Ref<HTMLDivElement>}
      renderRoot={renderLink}
      style={{ ...sharedStyle, textDecoration: "none" }}
      wrap="nowrap"
    >
      {content}
    </Group>
  ) : (
    // h={40} stops `rightSection` content, for example a Kbd, from growing the row.
    <UnstyledButton
      {...ariaProps}
      className="button-scale-effect"
      h={40}
      onClick={onClick}
      ref={ref as Ref<HTMLButtonElement>}
      style={{
        ...sharedStyle,
        alignItems: "center",
        display: "flex",
        gap: "var(--mantine-spacing-sm)",
        justifyContent: "flex-start",
      }}
    >
      {content}
    </UnstyledButton>
  );

  if (!collapsed) {
    return item;
  }

  return (
    <Tooltip label={<RailTooltip label={label} rightSection={rightSection} />} position="right">
      {item}
    </Tooltip>
  );
}

export type { SidebarNavItemProps };
export { SidebarNavItem };
