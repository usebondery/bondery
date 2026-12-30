import { writeToClipboard } from "#CopyButton/writeToClipboard.js";

const DEFAULT_COPIED_DURATION_MS = 2000;

/** Longer than the copied state: a failure needs time to read. */
const FAILED_DURATION_MS = 4000;

type ClipboardCopyState = "copied" | "failed" | "idle";

interface ClipboardCopyRequest {
  /** How long the state stays `copied`, in ms. Default 2000. */
  copiedDuration?: number;
  /** Called after the text reaches the clipboard. */
  onCopied?: () => void;
  /** The text to write. Pass a function when the text is only known at the click. */
  value: string | (() => string);
}

interface ClipboardCopyController {
  /** Drops the pending result and its timer, and goes back to `idle`. */
  cancel: () => void;
  copy: (request: ClipboardCopyRequest) => Promise<void>;
}

/**
 * The state of a copy control, without React, so a test can drive it. Only the newest copy
 * reports: a slow earlier write cannot overwrite the result of a later one.
 */
function createClipboardCopyController(
  onStateChange: (state: ClipboardCopyState) => void,
): ClipboardCopyController {
  let latestAttempt = 0;
  let resetTimer: ReturnType<typeof setTimeout> | undefined;

  function cancel() {
    latestAttempt += 1;
    clearTimeout(resetTimer);
    onStateChange("idle");
  }

  async function copy({
    copiedDuration = DEFAULT_COPIED_DURATION_MS,
    onCopied,
    value,
  }: ClipboardCopyRequest) {
    cancel();
    const attempt = latestAttempt;

    let result: ClipboardCopyState = "copied";
    try {
      await writeToClipboard(typeof value === "function" ? value() : value);
    } catch {
      result = "failed";
    }

    if (attempt === latestAttempt) {
      onStateChange(result);
      resetTimer = setTimeout(
        () => onStateChange("idle"),
        result === "copied" ? copiedDuration : FAILED_DURATION_MS,
      );
    }
    if (result === "copied") {
      onCopied?.();
    }
  }

  return { cancel, copy };
}

export {
  type ClipboardCopyController,
  type ClipboardCopyRequest,
  type ClipboardCopyState,
  createClipboardCopyController,
  FAILED_DURATION_MS,
};
