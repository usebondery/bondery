"use client";

import { type MantineColor, Tooltip } from "@mantine/core";
import type { ReactElement, ReactNode } from "react";
import { ActionIconButton } from "#ActionIconButton/ActionIconButton.js";
import { type InputSize, inputButtonSize } from "#InputWithButtons/buttonSizing.js";

interface InputButton {
  /** Mantine color. Default `gray`. */
  color?: MantineColor;
  disabled?: boolean;
  /** Tabler icon or other graphic. The button scales it, so pass no size. */
  icon: ReactNode;
  /** Stable React key. */
  id: string;
  /** For a toggle: whether it is on. Sets `aria-pressed`. */
  isPressed?: boolean;
  /** Keeps the tooltip open without hover, for a result the reader must not miss. */
  isTooltipOpen?: boolean;
  /** Leaves the focus in the input on a click, so the input does not blur. */
  keepsInputFocus?: boolean;
  /** Accessible name and tooltip. */
  label: string;
  onClick: () => void;
}

/**
 * The buttons at the right end of an input. Pass it as the `rightSection` of an input that cannot
 * be an `InputWithButtons`, such as a masked phone number, with `rightSectionPointerEvents="all"`
 * and `buttonSectionWidth` as `rightSectionWidth`.
 */
function InputButtons({
  buttons,
  size = "sm",
}: {
  buttons: InputButton[];
  size?: InputSize;
}): ReactElement {
  return (
    <div className="inputButtons">
      {buttons.map((button) => (
        <Tooltip
          key={button.id}
          label={button.label}
          opened={button.isTooltipOpen ? true : undefined}
        >
          <ActionIconButton
            aria-label={button.label}
            aria-pressed={button.isPressed}
            className="inputButton no-scale"
            color={button.color ?? "gray"}
            disabled={button.disabled}
            icon={button.icon}
            onClick={button.onClick}
            onMouseDown={button.keepsInputFocus ? (event) => event.preventDefault() : undefined}
            radius={0}
            size={inputButtonSize(size)}
            variant="subtle"
          />
        </Tooltip>
      ))}
    </div>
  );
}

export { type InputButton, InputButtons };
