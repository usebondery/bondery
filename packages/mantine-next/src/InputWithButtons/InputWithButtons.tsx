"use client";

import { TextInput, type TextInputProps } from "@mantine/core";
import type { ReactElement, ReactNode } from "react";
import { buttonSectionWidth } from "#InputWithButtons/buttonSizing.js";
import { type InputButton, InputButtons } from "#InputWithButtons/InputButtons.js";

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
      rightSection={buttons.length > 0 ? <InputButtons buttons={buttons} size={size} /> : undefined}
      rightSectionPointerEvents="all"
      rightSectionWidth={buttonSectionWidth(buttons.length)}
      size={size}
    />
  );
}

export { InputWithButtons, type InputWithButtonsProps };
