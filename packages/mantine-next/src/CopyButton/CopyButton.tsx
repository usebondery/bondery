"use client";

import { type ActionIconProps, Tooltip } from "@mantine/core";
import { IconCheck, IconCopy } from "@tabler/icons-react";
import type { ReactElement } from "react";
import { ActionIconButton } from "#ActionIconButton/ActionIconButton.js";
import { useClipboardCopy } from "#CopyButton/useClipboardCopy.js";

export interface CopyButtonProps extends Omit<ActionIconProps, "onClick" | "children"> {
  /** Duration in ms to show the copied state. Defaults to 2000. */
  copiedDuration?: number;
  /** Tooltip label shown after copying. */
  copiedLabel?: string;
  /** Tooltip label shown before copying. */
  copyLabel?: string;
  /** Called after a successful clipboard write. */
  onCopied?: () => void;
  /** The text that will be written to the clipboard on click. */
  value: string;
}

/**
 * An action icon button that copies a value to the clipboard.
 * Turns green and shows a check icon briefly after copying.
 */
export function CopyButton({
  value,
  copyLabel = "Copy",
  copiedLabel = "Copied!",
  copiedDuration,
  onCopied,
  variant = "subtle",
  size = "xs",
  ...props
}: CopyButtonProps): ReactElement {
  const { copy, isCopied } = useClipboardCopy({ duration: copiedDuration, onCopied, value });

  return (
    <Tooltip label={isCopied ? copiedLabel : copyLabel}>
      <ActionIconButton
        aria-label={isCopied ? copiedLabel : copyLabel}
        color={isCopied ? "green" : "gray"}
        icon={isCopied ? <IconCheck /> : <IconCopy />}
        onClick={copy}
        size={size}
        variant={variant}
        {...props}
      />
    </Tooltip>
  );
}
