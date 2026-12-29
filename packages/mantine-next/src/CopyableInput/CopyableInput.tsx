"use client";

import { IconEye, IconEyeOff } from "@tabler/icons-react";
import { type FocusEvent, type ReactElement, useState } from "react";
import { resolveCopyableInputType } from "#CopyableInput/inputType.js";
import { CopyFailureAlert } from "#CopyButton/CopyFailureAlert.js";
import { copyFeedback } from "#CopyButton/copyFeedback.js";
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
  /** Label of the copy button after a failed copy. Required, so it is never untranslated. */
  copyFailedLabel: string;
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
  copyFailedLabel,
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
  const { copy, state } = useClipboardCopy({ onCopied, value });

  function selectAll(event: FocusEvent<HTMLInputElement>) {
    event.currentTarget.select();
  }

  const copyButton: InputButton = {
    ...copyFeedback(state, { copiedLabel, copyFailedLabel, copyLabel }),
    id: "copy",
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
    <>
      <InputWithButtons
        {...inputProps}
        buttons={isSecret ? [revealButton, copyButton] : [copyButton]}
        classNames={isMonospace ? { input: "copyableInputMonospace" } : undefined}
        onFocus={selectAll}
        readOnly
        type={resolveCopyableInputType(isSecret, isRevealed)}
        value={value}
      />
      <CopyFailureAlert label={copyFailedLabel} state={state} />
    </>
  );
}

export { CopyableInput, type CopyableInputProps };
