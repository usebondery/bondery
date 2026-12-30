import { VisuallyHidden } from "@mantine/core";
import type { ReactElement } from "react";
import type { ClipboardCopyState } from "#CopyButton/clipboardCopyController.js";

interface CopyFailureAlertProps {
  label: string;
  state: ClipboardCopyState;
}

/**
 * Tells a screen reader that a copy failed. A new `aria-label` on the focused button is not read
 * out, so the failure needs a live region. Render it all the time: a region that exists before
 * its text changes is announced more reliably.
 */
function CopyFailureAlert({ label, state }: CopyFailureAlertProps): ReactElement {
  return <VisuallyHidden role="alert">{state === "failed" ? label : null}</VisuallyHidden>;
}

export { CopyFailureAlert };
