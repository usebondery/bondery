"use client";

import { type MantineColor, TextInput, type TextInputProps, Tooltip } from "@mantine/core";
import type { ReactElement, ReactNode } from "react";
import { ActionIconButton } from "#ActionIconButton/ActionIconButton.js";
import { buttonSectionWidth, inputButtonSize } from "#InputWithButtons/buttonSizing.js";

interface InputButton {
  /** Mantine color. Default `gray`. */
  color?: MantineColor;
  /** Tabler icon or other graphic. The button scales it, so pass no size. */
  icon: ReactNode;
  /** Stable React key. */
  id: string;
  /** For a toggle: whether it is on. Sets `aria-pressed`. */
  isPressed?: boolean;
  /** Keeps the tooltip open without hover, for a result the reader must not miss. */
  isTooltipOpen?: boolean;
  /** Accessible name and tooltip. */
  label: string;
  onClick: () => void;
}

interface InputWithButtonsProps
  extends Omit<
    TextInputProps,
    | "leftSection"
    | "leftSectionPointerEvents"
    | "rightSection"
    | "rightSectionPointerEvents"
    | "rightSectionWidth"
  > {
  /** Buttons at the right end of the input, left to right. */
  buttons: InputButton[];
  /**
   * The icon at the left end. Required: every input of this kind says what it holds, such as a
   * user, a password or a URL, so a reader finds the right field at a glance.
   */
  leftSection: ReactNode;
}

/**
 * A text input with buttons at its right end. The buttons sit inside the input's own right
 * section, so they share its background, its corner radius and its focus ring. Each one is as
 * tall as the input and as wide as it is tall, so it is easy to tap. A thin line separates the
 * buttons from each other and from the text.
 *
 * Use it for inputs that carry actions, such as copy or show and hide. `CopyableInput` is built
 * on it.
 */
function InputWithButtons({
  buttons,
  leftSection,
  size = "sm",
  ...inputProps
}: InputWithButtonsProps): ReactElement {
  return (
    <TextInput
      {...inputProps}
      leftSection={leftSection}
      leftSectionPointerEvents="none"
      rightSection={
        buttons.length > 0 ? (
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
                  icon={button.icon}
                  onClick={button.onClick}
                  radius={0}
                  size={inputButtonSize(size)}
                  variant="subtle"
                />
              </Tooltip>
            ))}
          </div>
        ) : undefined
      }
      rightSectionPointerEvents="all"
      rightSectionWidth={buttonSectionWidth(buttons.length)}
      size={size}
    />
  );
}

export { type InputButton, InputWithButtons, type InputWithButtonsProps };
