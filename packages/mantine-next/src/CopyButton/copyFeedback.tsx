import type { MantineColor } from "@mantine/core";
import { IconCheck, IconCopy, IconX } from "@tabler/icons-react";
import type { ReactElement } from "react";
import type { ClipboardCopyState } from "#CopyButton/clipboardCopyController.js";

interface CopyLabels {
  copiedLabel: string;
  copyFailedLabel: string;
  copyLabel: string;
}

interface CopyFeedback {
  color: MantineColor;
  icon: ReactElement;
  /** True after a failure. Touch has no hover, so the tooltip must open by itself. */
  isTooltipOpen: boolean;
  /** Tooltip and accessible name. */
  label: string;
}

/** How a copy button looks in each state. */
function copyFeedback(
  state: ClipboardCopyState,
  { copiedLabel, copyFailedLabel, copyLabel }: CopyLabels,
): CopyFeedback {
  switch (state) {
    case "copied":
      return { color: "green", icon: <IconCheck />, isTooltipOpen: false, label: copiedLabel };
    case "failed":
      return { color: "red", icon: <IconX />, isTooltipOpen: true, label: copyFailedLabel };
    default:
      return { color: "gray", icon: <IconCopy />, isTooltipOpen: false, label: copyLabel };
  }
}

export { copyFeedback };
