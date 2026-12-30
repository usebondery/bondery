"use client";

import { Button, type ButtonProps } from "@mantine/core";
import { cn } from "cn";
import type { MouseEventHandler, ReactElement, ReactNode, Ref } from "react";

export interface ToolbarMenuButtonProps
  extends Omit<ButtonProps, "color" | "leftSection" | "variant"> {
  /** Button label. A phone hides it visually and keeps it as the accessible name. */
  children: ReactNode;
  /** Required: a phone shows only this icon. */
  icon: ReactNode;
  /** Light primary when a filter, sort, or column choice is not the idle default. */
  isActive?: boolean;
  onClick?: MouseEventHandler<HTMLButtonElement>;
  /** Adds the open-menu scale class while the menu or popover is open. */
  opened?: boolean;
  /** Menu and popover targets attach their ref here. */
  ref?: Ref<HTMLButtonElement>;
}

/**
 * Shared trigger for toolbar menus and filter popovers.
 * Both states use variant `light`. Idle is gray. A non-default choice uses the theme primary.
 * Below `sm` the button collapses to a square with only the icon.
 */
export function ToolbarMenuButton({
  children,
  className,
  icon,
  isActive = false,
  opened = false,
  ref,
  ...props
}: ToolbarMenuButtonProps): ReactElement {
  return (
    <Button
      {...props}
      className={cn("phoneIconButton", className, opened && "button-scale-effect-active")}
      color={isActive ? undefined : "gray"}
      leftSection={icon}
      ref={ref}
      variant="light"
    >
      {children}
    </Button>
  );
}
