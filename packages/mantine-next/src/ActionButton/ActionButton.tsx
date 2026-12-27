"use client";

import { Button, type ButtonProps, Tooltip } from "@mantine/core";
import type { ComponentPropsWithRef, MouseEvent, ReactElement } from "react";

type NativeButtonProps = Omit<
  ComponentPropsWithRef<"button">,
  keyof ButtonProps | "aria-disabled" | "disabled"
>;

const TOOLTIP_EVENTS = { focus: true, hover: true, touch: true };

export interface ActionButtonProps extends Omit<ButtonProps, "disabled">, NativeButtonProps {
  /**
   * Why the button is off and what to do next. A text turns the button off and shows as its
   * tooltip. There is no `disabled` prop, so a button cannot be off without a reason. Use
   * `loading` while the action runs.
   */
  disabledReason?: string | null | undefined;
}

/**
 * The button of every Bondery app. It stays focusable while it is off, so the reason reaches
 * the mouse, the keyboard, a tap and a screen reader. A click does nothing, and a submit button
 * does not submit its form.
 */
export function ActionButton({
  disabledReason,
  loading,
  onClick,
  ...props
}: ActionButtonProps): ReactElement {
  const off = Boolean(disabledReason) && loading !== true;

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (off) {
      event.preventDefault();
      return;
    }
    onClick?.(event);
  };

  return (
    <Tooltip disabled={!off} events={TOOLTIP_EVENTS} label={disabledReason}>
      <Button
        type="button"
        {...props}
        aria-disabled={off || undefined}
        data-disabled={off || undefined}
        loading={loading ?? false}
        onClick={handleClick}
      />
    </Tooltip>
  );
}
