"use client";

import { Button, type ButtonProps, Loader } from "@mantine/core";
import { cn } from "cn";
import type {
  ButtonHTMLAttributes,
  ComponentPropsWithoutRef,
  ElementType,
  MouseEvent,
  ReactElement,
  ReactNode,
} from "react";

const ICON_SIZE = 20;

type StackButtonOwnProps = Omit<
  ButtonProps,
  "classNames" | "leftSection" | "loaderProps" | "loading" | "rightSection"
> & {
  /** Short note in a pill at the end of the button. It moves below the label when space is short. */
  badge?: ReactNode;
  /** `data-testid` for the badge. */
  badgeTestId?: string;
  children?: ReactNode;
  /** Leading icon, 20px. A button without one centers its label. */
  icon?: ReactNode;
  /** Shows a loader in the place of the icon and ignores clicks. The button does not fade. */
  isLoading?: boolean;
  /** Label to show while `isLoading`. */
  loadingLabel?: ReactNode;
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void;
};

type StackButtonProps = StackButtonOwnProps &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, keyof StackButtonOwnProps | "color">;

/** The props for `component="a"`, `component={Link}` and other root elements. */
type StackButtonAsProps<C extends ElementType> = StackButtonOwnProps & {
  component: C;
} & Omit<ComponentPropsWithoutRef<C>, keyof StackButtonOwnProps | "component">;

type StackButtonComponent = <C extends ElementType = "button">(
  props: C extends "button" ? StackButtonProps : StackButtonAsProps<C>,
) => ReactElement;

/** A full-width Mantine `Button` for a `ButtonStack`. */
function StackButtonBase({
  badge,
  badgeTestId,
  children,
  className,
  fullWidth = true,
  icon,
  isLoading = false,
  loadingLabel,
  onClick,
  size = "lg",
  ...props
}: StackButtonProps): ReactElement {
  // `disabled` would fade the button, so a busy button only refuses the click. This also stops a
  // form submit and a link.
  function handleClick(event: MouseEvent<HTMLButtonElement>): void {
    if (isLoading) {
      event.preventDefault();
      return;
    }
    onClick?.(event);
  }

  const label = isLoading && loadingLabel ? loadingLabel : children;
  const leading = isLoading ? (
    <Loader aria-hidden="true" color="currentColor" size={ICON_SIZE} />
  ) : (
    icon
  );

  return (
    <Button
      {...props}
      aria-busy={isLoading || undefined}
      aria-disabled={isLoading || undefined}
      className={cn("stackButton", className)}
      classNames={{ inner: "stackButtonInner", label: "stackButtonContent" }}
      fullWidth={fullWidth}
      onClick={handleClick}
      size={size}
    >
      {leading ? <span className="stackButtonIcon">{leading}</span> : null}
      <span className="stackButtonText" data-plain={leading ? undefined : true}>
        <span className="stackButtonLabel">{label}</span>
        {badge ? (
          <span className="stackButtonBadge" data-testid={badgeTestId}>
            {badge}
          </span>
        ) : null}
      </span>
    </Button>
  );
}

const StackButton = StackButtonBase as StackButtonComponent;

export { StackButton, type StackButtonProps };
