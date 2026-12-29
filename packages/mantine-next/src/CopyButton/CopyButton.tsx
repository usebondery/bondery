"use client";

import { type ActionIconProps, Tooltip } from "@mantine/core";
import type { ReactElement } from "react";
import { ActionIconButton } from "#ActionIconButton/ActionIconButton.js";
import { CopyFailureAlert } from "#CopyButton/CopyFailureAlert.js";
import { copyFeedback } from "#CopyButton/copyFeedback.js";
import { useClipboardCopy } from "#CopyButton/useClipboardCopy.js";

export interface CopyButtonProps extends Omit<ActionIconProps, "color" | "onClick" | "children"> {
  /** Duration in ms to show the copied state. Defaults to 2000. */
  copiedDuration?: number;
  /** Tooltip label shown after copying. */
  copiedLabel?: string;
  /** Tooltip label shown when the copy failed. Required, so a failure is never untranslated. */
  copyFailedLabel: string;
  /** Tooltip label shown before copying. */
  copyLabel?: string;
  /** Called after a successful clipboard write. */
  onCopied?: () => void;
  /** The text that will be written to the clipboard on click. */
  value: string;
}

/**
 * An action icon button that copies a value to the clipboard.
 * Turns green and shows a check icon briefly after copying. After a failure it turns red and
 * opens its tooltip, so the failure also shows on touch.
 */
export function CopyButton({
  value,
  copyLabel = "Copy",
  copiedLabel = "Copied!",
  copyFailedLabel,
  copiedDuration,
  onCopied,
  variant = "subtle",
  size = "xs",
  ...props
}: CopyButtonProps): ReactElement {
  const { copy, state } = useClipboardCopy({ copiedDuration, onCopied, value });
  const feedback = copyFeedback(state, { copiedLabel, copyFailedLabel, copyLabel });

  return (
    <>
      <Tooltip label={feedback.label} opened={feedback.isTooltipOpen ? true : undefined}>
        <ActionIconButton
          aria-label={feedback.label}
          color={feedback.color}
          icon={feedback.icon}
          onClick={copy}
          size={size}
          variant={variant}
          {...props}
        />
      </Tooltip>
      <CopyFailureAlert label={copyFailedLabel} state={state} />
    </>
  );
}
