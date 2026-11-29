"use client";

import { IconCheck, IconCopy, IconEye, IconEyeOff } from "@tabler/icons-react";
import { type FocusEvent, type ReactElement, useState } from "react";
import { resolveCopyableInputType } from "#CopyableInput/inputType.js";
import { useClipboardCopy } from "#CopyButton/useClipboardCopy.js";
import {
  type InputButton,
  InputWithButtons,
  type InputWithButtonsProps,
} from "#InputWithButtons/index.js";

interface CopyableInputProps
  extends Omit<
    InputWithButtonsProps,
    "buttons" | "classNames" | "label" | "onFocus" | "readOnly" | "type" | "value"
  > {
  copiedLabel?: string;
  copyLabel?: string;
  /** Accessible label of the reveal button while the value is visible. */
  hideLabel?: string;
  /** Show the read-only value in a monospace font. Use it for URLs, hosts and codes. */
  isMonospace?: boolean;
  /** Mask the value and add a show/hide button. Copy still copies the real value. */
  isSecret?: boolean;
  label: string;
  /** Called after the value reaches the clipboard. */
  onCopied?: () => void;
  /** Accessible label of the reveal button while the value is hidden. */
  showLabel?: string;
  value: string;
}

/**
 * A read-only input with a copy button, built on `InputWithButtons`. It needs a `leftSection`
 * icon that says what the value is. Focus selects the whole value, so a reader can also copy it
 * by hand. With `isSecret` the value is masked and a toggle reveals it.
 */
function CopyableInput({
  copiedLabel = "Copied!",
  copyLabel = "Copy",
  hideLabel = "Hide",
  isMonospace = false,
  isSecret = false,
  onCopied,
  showLabel = "Show",
  value,
  ...inputProps
}: CopyableInputProps): ReactElement {
  const [isRevealed, setIsRevealed] = useState(false);
  const { copy, isCopied } = useClipboardCopy({ onCopied, value });

  function selectAll(event: FocusEvent<HTMLInputElement>) {
    event.currentTarget.select();
  }

  const copyButton: InputButton = {
    color: isCopied ? "green" : "gray",
    icon: isCopied ? <IconCheck /> : <IconCopy />,
    id: "copy",
    label: isCopied ? copiedLabel : copyLabel,
    onClick: copy,
  };
  const revealButton: InputButton = {
    icon: isRevealed ? <IconEyeOff /> : <IconEye />,
    id: "reveal",
    isPressed: isRevealed,
    label: isRevealed ? hideLabel : showLabel,
    onClick: () => setIsRevealed((current) => !current),
  };

  return (
    <InputWithButtons
      {...inputProps}
      buttons={isSecret ? [revealButton, copyButton] : [copyButton]}
      classNames={isMonospace ? { input: "copyableInputMonospace" } : undefined}
      onFocus={selectAll}
      readOnly
      type={resolveCopyableInputType(isSecret, isRevealed)}
      value={value}
    />
  );
}

export { CopyableInput, type CopyableInputProps };
